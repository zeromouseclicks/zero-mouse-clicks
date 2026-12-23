/* New BIM 5D · WebMCP: offers the assistant's functions to AI agents that work in the browser (Chrome's
   document.modelContext, in origin trial in 2026). The agent uses its own model and account; nothing is configured
   here and no key is asked. Each call shows in the chat as "Agent · …" and is done like the assistant's own calls,
   on the model open in this tab; the agent gets back what the chat said. */

// fuller descriptions than tools.json (written short for Plumb): an outside agent knows nothing about the app
const ABOUT = {
  export: 'Download a report of the open model: full report, budget, schedule, cost control, quantities, a picture of the 3D view or the element list, as Excel, PDF, Word or PNG.',
  tell: 'Tell a project figure: total cost, duration, the most expensive items, or progress (SPI/CPI at the cut-off date).',
  view: 'Open a view of the app: 3D model, budget, unit prices, items not priced, 4D schedule, cost control, dashboard, price base, quantities, RFIs or help.',
  find: 'Highlight elements in the 3D view, by category, type, name or material as written by the user (e.g. "doors", "concrete columns").',
  plan: 'Show the plan view of one level, named as the user wrote it (e.g. "level 2", "roof").',
  go_to: 'Show the 4D model at a moment of the schedule: a date, a month, "day 40" or a percent like "50%".',
  set_date: 'Set the project start date or the progress cut-off date. Changes the schedule; undo by setting the old date again.',
  display: 'Change what the 3D view shows: critical path, all activities, play the 4D, record the 4D as a video the user downloads (video_4d, about 20 s), x-ray on/off, colour by cost, chapter, priced or model, top/front/iso view, fit, show all.',
  settings: 'Switch the sample price base (Colombia COP or United States USD), the units (metric or imperial) or the app language (Spanish or English).',
  query: 'Answer a question on the open model\'s elements, from its own data: how many (count), what they cost (cost), their quantities (quantity) or when they are built (dates). Optional level.',
  what_if: 'Make a schedule activity take more days (negative: fewer) and report the new finish date. The user can undo it in the chat.',
  set_value: 'Change a unit price, quantity or duration of a budget item (or every price with item "all"): set a value, add to it, or change it by a percent. The user can undo it in the chat.',
  app: 'Files and help: open the sample model, open or add a model file (the user picks it), upload a price base, download the price template, fill example progress, start the tour, help, contact.',
};
const READ_ONLY = new Set(['tell', 'query']);
const CHANGES = new Set(['set_date', 'what_if', 'set_value', 'settings']);

export async function start(asst) {
  const mc = globalThis.document && document.modelContext;
  if (!mc || typeof mc.registerTool !== 'function') return false;
  const tools = await fetch('/apps/new-bim-5d/tools.json?v=2').then((r) => r.json());
  for (const t of tools) {
    const f = t.function;
    await mc.registerTool({
      name: 'new_bim_5d_' + f.name,
      description: 'New BIM 5D (construction app: 3D model, 4D schedule, 5D budget, open in this tab). ' + (ABOUT[f.name] || f.description),
      inputSchema: f.parameters,
      annotations: { readOnlyHint: READ_ONLY.has(f.name), consequentialHint: CHANGES.has(f.name) },
      execute: async (args) => asst.agentCall({ name: f.name, args: args || {} }).text,
    }).catch((e) => console.warn('WebMCP: could not offer', f.name, e));
  }
  return true;
}
