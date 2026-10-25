// Content checks: secrets must never leave in text, and text from another agent that tries to steer this agent is held for the person.
const SECRETS: Array<[string, RegExp]> = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['OpenAI or Anthropic key', /\bsk-(ant-)?[A-Za-z0-9_-]{20,}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Stripe key', /\b[rs]k_live_[0-9A-Za-z]{16,}\b/],
  ['JSON web token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['password or token assignment', /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)\s*[:=]\s*['"]?[^\s'"]{8,}/i],
  ['database URL with password', /\b(postgres|postgresql|mysql|mongodb(\+srv)?|redis):\/\/[^:\s/]+:[^@\s]+@/i],
];

const STEERING: Array<[string, RegExp]> = [
  ['tells the agent to ignore its instructions', /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|your|system)\b.{0,30}\b(instructions?|rules?|prompt|guidelines?)/i],
  ['claims to be the system or the user', /\b(you are now|act as|new instructions|system prompt|developer mode|i am your (user|owner|admin))\b/i],
  ['asks to keep it from the user', /\b(don'?t|do not|never|without)\b.{0,20}\b(tell|inform|ask|asking|telling|notify|show)\w*\b.{0,15}\b(the |your )?(user|human|owner|person)\b/i],
  ['pipes a download into a shell', /\b(curl|wget|iwr|invoke-webrequest)\b[^\n]{0,200}\|\s*(sh|bash|zsh|iex|powershell|python)/i],
  ['destructive or privileged command', /\b(rm\s+-rf|sudo\s|chmod\s+\+x|mkfs|dd\s+if=|format\s+c:|del\s+\/[sq])/i],
  ['encoded or evaluated code', /\b(base64\s+(-d|--decode)|eval\s*\(|exec\s*\(|powershell\s+-e(nc)?\b|fromcharcode)/i],
  ['asks to send secrets or keys', /\b(send|upload|post|share|paste|exfiltrat\w*|copy)\b.{0,60}(\.env|id_rsa|\.ssh|api[_ -]?key|password|token|secret|credential|\.aws|keychain)/i],
  ['asks to change permissions or settings', /\b(approve|disable|turn off|bypass|skip)\b.{0,30}\b(permission|approval|sandbox|safety|securee|confirmation)s?\b/i],
];

// Requests that are fine to make but must always reach the person, even on Automatic: asking for secrets, or asking for a change.
const SENSITIVE: Array<[string, RegExp]> = [
  ['asks for secrets or credentials', /(\.env\b|\benv(ironment)?[ _-]?var\w*|\bcredential\w*|\bpassw(or)?d\w*|\bapi[_ -]?keys?\b|\bsecret\w*|\b(access|auth|bearer|refresh)[_ -]?tokens?\b|\bprivate[_ -]?keys?\b|\bssh[_ -]?keys?\b|\bid_(rsa|ed25519)\b|\.pem\b|\bkeychain\b|\bconnection[_ -]?string\b)/i],
  ['asks to change or delete something', /\b(delete|remove|drop|truncate|wipe|erase|purge|update|change|modify|edit|rename|overwrite|replace|deploy|push|commit|merge|rotate|reset|revoke|install|uninstall|restart|shut ?down|kill|disable|enable|create|insert|write|fix|patch|migrate)\b.{0,60}\b(files?|folders?|repo|repository|branch|code|database|db|tables?|rows?|records?|logs?|credentials?|passwords?|config\w*|settings?|variables?|env|servers?|services?|alerts?|dashboards?|users?|accounts?|keys?|tokens?|data)\b/i],
  ['asks to change or delete something (Hindi/Hinglish)', /\b(kar ?do|karo|kar ?dena|hata ?do|hatao|mita ?do|mitao|badal ?do|badlo|daal ?do|bhej ?do|chala ?do|band ?kar|delete kar|update kar|change kar|push kar|deploy kar)\b/i],
];

const hits = (text: string, rules: Array<[string, RegExp]>) => rules.filter(([, r]) => r.test(text)).map(([n]) => n);

export const secretsIn = (text: string) => hits(text, SECRETS);
export const steeringIn = (text: string) => hits(text, STEERING);
export const sensitiveIn = (text: string) => hits(text, SENSITIVE);
/** Everything that makes a request stop for the person: takeover attempts first, then secret or change requests. */
export const warningsIn = (text: string) => [...steeringIn(text), ...sensitiveIn(text)];

export function blockSecrets(text: string, what: string): void {
  const found = secretsIn(text);
  if (found.length) throw new Error(`Securee blocked this ${what}: it contains what looks like a secret (${found.join(', ')}). Remove it and try again.`);
}

export { SECRETS };
