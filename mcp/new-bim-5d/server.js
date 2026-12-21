#!/usr/bin/env node
/* New BIM 5D MCP server (stdio). For Claude Code, Claude Cowork, Codex or any MCP client:
   a Revit .rvt or .ifc model on this computer → quantities, budget, 4D schedule, what-ifs and Excel.
   Runs on this computer: the model file is never uploaded, and no key or account is needed. */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { resolve } from 'node:path';
import { Project } from './core.js';

const P = new Project();
const server = new McpServer({ name: 'new-bim-5d', version: '1.0.0' }, {
  instructions: 'New BIM 5D turns a Revit (.rvt) or IFC model on this computer into quantities, a 5D budget and a 4D schedule with its critical path. ' +
    'Start with open_model and an absolute path. Prices are a labelled sample base (United States USD or Colombia COP), not a quote: say so when you give costs. ' +
    'Changes (set_value, what_if) stay in this session and can be undone with undo. The same app runs in the browser at https://zeromouseclicks.com/apps/new-bim-5d/.',
});
const out = (x) => ({ content: [{ type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x, null, 1) }] });
const tool = (name, cfg, fn) => server.registerTool(name, cfg, async (a) => {
  try { return out(await fn(a || {})); } catch (e) { return { content: [{ type: 'text', text: String(e && e.message || e) }], isError: true }; }
});

tool('open_model', {
  title: 'Open a model',
  description: 'Read a Revit .rvt (2023–2027; 2024–2025 best) or an .ifc file from this computer, measure every element, price it and build the schedule. Returns the budget and schedule summary. add=true adds it to the open model (federated, e.g. structure + architecture).',
  inputSchema: { path: z.string().describe('absolute path of the .rvt or .ifc file'), add: z.boolean().optional(), region: z.enum(['US', 'CO']).optional().describe('sample price base: US (USD, imperial) or CO (COP, metric)'),
    units: z.enum(['imperial', 'metric']).optional(), start: z.string().optional().describe('project start date, YYYY-MM-DD') },
}, (a) => P.open(resolve(a.path), a));

tool('get_summary', { title: 'Project summary', description: 'Budget totals, schedule dates and cost by category of the open model.', inputSchema: {}, annotations: { readOnlyHint: true } }, () => P.summary());

tool('query', {
  title: 'Question on the elements',
  description: 'Answer from the model\'s own data: how many elements (count), what they cost (cost), their quantities (quantity) or when they are built (dates). what: a category, type, name or material as the user said it ("columns", "vigas", "concrete"); level optional ("level 3", "nivel 2", "roof").',
  inputSchema: { measure: z.enum(['count', 'cost', 'quantity', 'dates']), what: z.string(), level: z.string().optional() },
  annotations: { readOnlyHint: true },
}, (a) => P.query(a));

tool('get_budget', {
  title: 'Budget', description: 'The 5D budget: by chapter, or every item with quantity, unit, unit price and total (WBS numbered).',
  inputSchema: { detail: z.enum(['chapters', 'items']).optional() }, annotations: { readOnlyHint: true },
}, (a) => P.budgetRows(a.detail || 'items'));

tool('get_schedule', {
  title: 'Schedule', description: 'The 4D schedule: activities with working days, start, finish, total float, critical flag and predecessors.',
  inputSchema: {}, annotations: { readOnlyHint: true },
}, () => P.scheduleRows());

tool('what_if', {
  title: 'What if an activity takes longer', description: 'Make a schedule activity take more working days (negative: fewer) and get the new finish date. activity: its name or what it builds ("beams", "Structure L3").',
  inputSchema: { activity: z.string(), days: z.number().int() },
}, (a) => P.whatIf(a));

tool('set_value', {
  title: 'Change a price, quantity or duration',
  description: 'Change the unit price or quantity of budget items (item: WBS like "3.4", a code, words, or "all" for every item), or an activity duration. mode: set (default), add, or percent. Values in the units shown by get_budget.',
  inputSchema: { field: z.enum(['price', 'quantity', 'duration']), item: z.string(), value: z.number(), mode: z.enum(['set', 'add', 'percent']).optional() },
}, (a) => P.setValue(a));

tool('undo', { title: 'Undo', description: 'Undo the last set_value or what_if.', inputSchema: {} }, () => P.undoLast());

tool('settings', {
  title: 'Price base, units and start', description: 'Switch the sample price base (US or CO), the units (imperial or metric) or the start date (YYYY-MM-DD), and recompute.',
  inputSchema: { region: z.enum(['US', 'CO']).optional(), units: z.enum(['imperial', 'metric']).optional(), start: z.string().optional() },
}, (a) => P.configure(a));

tool('export_excel', {
  title: 'Export to Excel', description: 'Write an .xlsx with the summary, the budget, the schedule and every element with its item, quantity and cost.',
  inputSchema: { path: z.string().describe('absolute path of the .xlsx to write') },
}, (a) => P.exportExcel(resolve(a.path)));

await server.connect(new StdioServerTransport());
