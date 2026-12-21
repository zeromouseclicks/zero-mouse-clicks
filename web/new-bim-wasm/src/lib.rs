//! New IFC's bridge to rvt-rs. One model at a time lives in WebAssembly memory:
//! `open` reads the file and returns a small JSON summary, then the page asks for
//! the 3D view (`glb`), the schedules (`elements_csv`, `rooms_csv`) and the IFC
//! (`ifc`) only when it needs them. Nothing here touches the network.
use std::cell::RefCell;

use rvt::RevitFile;
use rvt::control::{ProgressEvent, WalkerControl};
use rvt::ifc::{
    ExportOptions, ExportQualityMode, ExportRun, IfcModel, SavedMeshChoice,
    gltf::model_to_glb,
    scene_graph::{build_schedule, element_info_panel},
    run_export_with_limits_and_control,
    schedule_csv::{CsvOptions, LengthUnit, elements_csv, rooms_csv},
    step_writer::{StepOptions, write_step_to},
};
use rvt::reader::OpenLimits;
use wasm_bindgen::prelude::*;

thread_local! {
    static MODEL: RefCell<Option<IfcModel>> = const { RefCell::new(None) };
    static PROGRESS: RefCell<Option<(js_sys::Function, String, i64)>> = const { RefCell::new(None) };
}

fn err<E: std::fmt::Display>(e: E) -> JsValue { JsValue::from_str(&e.to_string()) }

fn forward(ev: ProgressEvent) {
    PROGRESS.with(|slot| {
        let Ok(mut slot) = slot.try_borrow_mut() else { return };
        let Some((f, last_stage, last_pct)) = slot.as_mut() else { return };
        let pct = ev.total.filter(|t| *t > 0).map(|t| (ev.done.saturating_mul(100) / t) as i64).unwrap_or(-1);
        let stage = ev.stage.as_str();
        if stage == last_stage.as_str() && pct == *last_pct { return; }
        *last_stage = stage.to_string(); *last_pct = pct;
        let _ = f.call2(&JsValue::NULL, &JsValue::from_str(stage), &JsValue::from_f64(pct as f64));
    });
}

/// Revit release and document identity, read instantly from the file header.
#[wasm_bindgen(js_name = fileInfo)]
pub fn file_info(bytes: &[u8]) -> Result<String, JsValue> {
    let m = rvt::metadata::read_metadata_from(std::io::Cursor::new(bytes)).map_err(err)?;
    serde_json::to_string(&m).map_err(err)
}

/// Read the model (Revit 2023 to 2027 give typed elements with geometry) and keep it.
/// Returns `{ diagnostics, phases, entities, storeys }` as JSON.
#[wasm_bindgen]
pub fn open(bytes: Vec<u8>, large: bool, progress: Option<js_sys::Function>) -> Result<String, JsValue> {
    std::panic::set_hook(Box::new(|info| web_sys_log(&format!("rvt-rs panic: {info}"))));
    MODEL.with(|m| m.borrow_mut().take());
    let control = match progress {
        Some(f) => { PROGRESS.with(|s| *s.borrow_mut() = Some((f, String::new(), -2))); WalkerControl::new().with_progress(forward) }
        None => WalkerControl::default(),
    };
    let limits = rvt::cli::open_limits(None, None, large);
    let mut walker = rvt::walker::WalkerLimits::default();
    if large { walker.max_scan_bytes = rvt::cli::LARGE_MODEL_MAX_INFLATE_BYTES; }
    let meta = rvt::metadata::read_metadata_from(std::io::Cursor::new(&bytes[..])).ok();
    let result = (|| {
        let mut rf = RevitFile::open_bytes_with_limits(bytes, limits as OpenLimits).map_err(err)?;
        let options = ExportOptions::default()
            .with_mode(ExportQualityMode::parse("scaffold").map_err(err)?)
            .with_saved_meshes(SavedMeshChoice::All);   // saved meshes on every release (2015 to 2027), not only 2023 to 2027
        let run = run_export_with_limits_and_control(&mut rf, &options, walker, &control).map_err(err)?;
        let ExportRun { model, diagnostics, .. } = run;
        let phases = rf.project_phases();
        let json = serde_json::json!({
            "meta": meta,
            "diagnostics": diagnostics,
            "phases": phases,
            "entities": model.entities.len(),
        });
        MODEL.with(|m| *m.borrow_mut() = Some(model));
        serde_json::to_string(&json).map_err(err)
    })();
    PROGRESS.with(|s| s.borrow_mut().take());
    result
}

fn with_model<T>(f: impl FnOnce(&IfcModel) -> Result<T, JsValue>) -> Result<T, JsValue> {
    MODEL.with(|m| match m.borrow().as_ref() { Some(model) => f(model), None => Err(JsValue::from_str("no model open")) })
}

/// The 3D view: glTF 2.0 binary in metres, Y up; each node's extras carry entityIndex and ifcType.
#[wasm_bindgen]
pub fn glb() -> Result<Vec<u8>, JsValue> { with_model(|m| Ok(model_to_glb(m))) }

/// The IFC4 file as bytes (ISO 10303-21 text).
#[wasm_bindgen]
pub fn ifc() -> Result<Vec<u8>, JsValue> {
    with_model(|m| { let mut out = Vec::new(); write_step_to(m, &StepOptions::default(), &mut out).map_err(err)?; Ok(out) })
}

/// Element schedule in metres, one row per element the IFC writes.
#[wasm_bindgen(js_name = elementsCsv)]
pub fn elements(excel: bool) -> Result<String, JsValue> {
    with_model(|m| Ok(elements_csv(m, &CsvOptions { unit: LengthUnit::Metres, excel_bom: excel })))
}

/// Room schedule in metres and square metres.
#[wasm_bindgen(js_name = roomsCsv)]
pub fn rooms(excel: bool) -> Result<String, JsValue> {
    with_model(|m| Ok(rooms_csv(m, &CsvOptions { unit: LengthUnit::Metres, excel_bom: excel })))
}

/// Every element the IFC writes: entity_index, ifc_type, name, storey, material, guid (Revit id), by storey elevation.
#[wasm_bindgen]
pub fn schedule() -> Result<String, JsValue> {
    with_model(|m| serde_json::to_string(&build_schedule(m).rows).map_err(err))
}

/// The properties panel of one element (by entity index), or `null`.
#[wasm_bindgen]
pub fn info(entity_index: usize) -> Result<String, JsValue> {
    with_model(|m| serde_json::to_string(&element_info_panel(m, entity_index)).map_err(err))
}

/// Free the model.
#[wasm_bindgen]
pub fn close() { MODEL.with(|m| m.borrow_mut().take()); }

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = error)]
    fn web_sys_log(s: &str);
}
