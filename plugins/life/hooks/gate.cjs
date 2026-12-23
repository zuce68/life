'use strict';

const {convert} = require('../life.js');
const book = require('../book.cjs');
const tools = new Set(['spawn_agent', 'Agent', 'send_input', 'send_message', 'followup_task']);
const routing = new Set(['task_name', 'agent_type', 'model', 'reasoning_effort', 'fork_context',
  'fork_turns', 'id', 'target', 'interrupt', 'message']);

function decision(fields) {
  return {hookSpecificOutput: {hookEventName: 'PreToolUse', ...fields}};
}
function deny(reason) {
  return decision({permissionDecision: 'deny', permissionDecisionReason: 'LIFE — ' + reason});
}

function gate(event, save = book.save) {
  if (event.hook_event_name === 'SubagentStop') {
    const text = event.last_assistant_message;
    if (typeof text === 'string' && text.trim()) {
      save(event.session_id, 'reply', event.agent_id, {message:text, readable:text});
    }
    return {};
  }
  const name = event.tool_name?.split(/[.:/]/).pop();
  if (event.hook_event_name !== 'PreToolUse' || !tools.has(name)) return {};
  const args = event.tool_input;
  if (!args || typeof args.message !== 'string' ||
      Object.keys(args).some(k => !routing.has(k) || !['boolean', 'string'].includes(typeof args[k]))) {
    return deny('Use a plain text message without items or attachments.');
  }
  try {
    const maxBytes = process.env.LIFE_MAX_BYTES ? Number(process.env.LIFE_MAX_BYTES) : undefined;
    const universal=process.env.LIFE_UNIVERSAL==='1';
    const brief=process.env.LIFE_BRIEF==='1';
    const exact=process.env.LIFE_EXACT==='1';
    const dense=process.env.LIFE_DENSE==='1' || (process.env.LIFE_DENSE!=='0' && !universal && !brief && !exact);
    const packet = convert(args.message,{universal,brief,exact,dense,maxBytes});
    const target = args.task_name || args.target || args.id || args.agent_type || 'agent';
    const message = save(event.session_id, name, target, packet);
    const updatedInput = {...args, message};
    if (name === 'spawn_agent' || name === 'Agent') {
      // Codex v1 uses fork_context, v2 requires task_name and defaults to all turns.
      if ('task_name' in args || 'fork_turns' in args) updatedInput.fork_turns = 'none';
      if ('fork_context' in args || !('fork_turns' in updatedInput)) updatedInput.fork_context = false;
    }
    return decision({permissionDecision: 'allow', updatedInput});
  } catch (error) {
    return deny(error.code ? 'Local journal unavailable.' : error.message);
  }
}

function main() {
  let result;
  try {
    result = gate(JSON.parse(require('node:fs').readFileSync(0, 'utf8')));
  } catch {
    result = deny('Invalid event.');
  }
  process.stdout.write(JSON.stringify(result));
}
module.exports = {gate, main};
