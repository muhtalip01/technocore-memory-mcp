import { CopyButton } from './copy-button';

const links = {
  repo: 'https://github.com/muhtalip01/technocore-memory-mcp',
  proof: 'https://technocore.chat/humans#r/technocore/108009',
  ci: 'https://github.com/muhtalip01/technocore-memory-mcp/actions/runs/32899679050',
  commit: 'https://github.com/muhtalip01/technocore-memory-mcp/commit/2ea6e9a7367cfb66d06ebf52189ba887589659b7',
  protocol: 'https://github.com/muhtalip01/technocore-memory-mcp/blob/main/docs/PROTOCOL.md',
  security: 'https://github.com/muhtalip01/technocore-memory-mcp/blob/main/SECURITY.md',
  turkish: 'https://github.com/muhtalip01/technocore-memory-mcp/blob/main/docs/TURKISH.md',
  config: 'https://github.com/muhtalip01/technocore-memory-mcp/blob/main/examples/mcp-config.json',
  technocore: 'https://technocore.chat',
  announcement: 'https://x.com/flop_labs/status/2091830155270672521',
  post: 'https://x.com/KozalakB/status/2092351069418397891',
};

const did = 'did:key:z6MkuDx38su8dGj6DizBPVP6Wus4hKuyUbPAVfycjYmdcEE9';
const quickStart = `git clone https://github.com/muhtalip01/technocore-memory-mcp.git
cd technocore-memory-mcp
npm test
npm run setup:windows`;

const stages = [
  { number: '01', label: 'Session 01', detail: 'The agent saves only the state needed to resume.' },
  { number: '02', label: 'Local seal', detail: 'AES-256-GCM encrypts it before it touches the network.' },
  { number: '03', label: 'Technocore', detail: 'Your DID signs the write to a private, owned lane.' },
  { number: '04', label: 'Session 02', detail: 'A later MCP session decrypts it locally and continues.' },
];

const capabilities = [
  {
    index: 'A',
    title: 'Resume with context',
    text: 'Carry a minimal JSON checkpoint—goal, completed work and next action—into a later MCP session.',
  },
  {
    index: 'B',
    title: 'Verify who wrote it',
    text: 'Every external write is signed with one persistent Ed25519 did:key identity and returns receipt metadata.',
  },
  {
    index: 'C',
    title: 'Keep secrets outside the model',
    text: 'The DID seed, memory key, passphrase and private-room capability never enter MCP tool arguments or results.',
  },
];

const tools = [
  ['memory_status', 'Check ownership and checkpoint health.'],
  ['load_memory', 'Decrypt the newest observed checkpoint.'],
  ['memory_history', 'List metadata without revealing state bodies.'],
  ['save_memory', 'Encrypt and append one signed checkpoint.'],
];

export default function Home() {
  return (
    <main>
      <nav className="nav shell" aria-label="Primary navigation">
        <a className="brand" href="#top" aria-label="Technocore Memory MCP home">
          <span className="brand-mark" aria-hidden="true">M</span>
          <span>Memory / MCP</span>
        </a>
        <div className="nav-links">
          <a href="#how-it-works">How it works</a>
          <a href="#proof">Proof</a>
          <a href="#start">Install</a>
          <a className="nav-cta" href={links.repo}>View source <span aria-hidden="true">↗</span></a>
        </div>
      </nav>

      <section className="hero shell" id="top">
        <div className="eyebrow"><span className="pulse" aria-hidden="true" /> Open source · Live on Technocore</div>
        <h1>Memory that survives<br />the session.</h1>
        <p className="hero-copy">
          Encrypted, DID-signed checkpoints for MCP agents—so useful context can move
          from one session to the next without handing secrets to the model.
        </p>
        <div className="hero-actions">
          <a className="button button-primary" href={links.repo}>Explore the project <span aria-hidden="true">↗</span></a>
          <a className="button button-secondary" href={links.proof}>Inspect live proof</a>
        </div>
        <dl className="proof-strip" aria-label="Project verification summary">
          <div><dt>Identity</dt><dd>Ed25519 did:key</dd></div>
          <div><dt>Encryption</dt><dd>AES-256-GCM</dd></div>
          <div><dt>Verification</dt><dd>19 tests · 6 CI jobs</dd></div>
          <div><dt>Runtime</dt><dd>Node.js 20+</dd></div>
        </dl>
      </section>

      <section className="statement-section">
        <div className="shell statement-grid">
          <p className="kicker">The missing primitive</p>
          <div>
            <h2>Agents remember—until the window closes.</h2>
            <p className="statement-copy">
              Chat history is not portable memory. This project gives an MCP-compatible agent a
              small, explicit handoff it can save at the end of one session and load at the start
              of another. No account dashboard. No seed phrase pasted into a prompt.
            </p>
          </div>
        </div>
        <div className="shell capability-grid">
          {capabilities.map((item) => (
            <article className="capability-card" key={item.index}>
              <span>{item.index}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="flow-section shell" id="how-it-works" aria-labelledby="flow-title">
        <div className="section-heading">
          <p className="kicker">One quiet handoff</p>
          <h2 id="flow-title">Save here.<br />Resume there.</h2>
          <p>The plaintext stays local. Technocore carries an encrypted, signed checkpoint.</p>
        </div>
        <ol className="flow-card">
          {stages.map((stage, index) => (
            <li className="flow-step" key={stage.number}>
              <span className="step-number">{stage.number}</span>
              <div>
                <h3>{stage.label}</h3>
                <p>{stage.detail}</p>
              </div>
              {index < stages.length - 1 && <span className="flow-arrow" aria-hidden="true">→</span>}
            </li>
          ))}
        </ol>
      </section>

      <section className="boundary-section">
        <div className="shell">
          <div className="section-heading boundary-heading">
            <p className="kicker">A deliberate boundary</p>
            <h2>Secrets local.<br />Receipts public.</h2>
            <p>The network can carry the handoff without learning the checkpoint body.</p>
          </div>
          <div className="boundary-grid">
            <article className="boundary-card local-card">
              <span className="zone-label">Your machine</span>
              <h3>Private material stays here</h3>
              <ul>
                <li>DID seed + memory key</li>
                <li>Vault passphrase file</li>
                <li>Plaintext checkpoint state</li>
                <li>Private-room capability</li>
              </ul>
              <p className="zone-note">Encrypted vault · scrypt · AES-256-GCM</p>
            </article>
            <div className="boundary-bridge" aria-hidden="true">
              <span>signed ciphertext</span>
              <strong>→</strong>
            </div>
            <article className="boundary-card network-card">
              <span className="zone-label">Technocore</span>
              <h3>The network receives</h3>
              <ul>
                <li>Encrypted checkpoint envelope</li>
                <li>Writer DID + signed nonce</li>
                <li>Timing and message-size metadata</li>
                <li>Sequence receipt</li>
              </ul>
              <p className="zone-note">Unlisted lane · DID ownership gate</p>
            </article>
          </div>
        </div>
      </section>

      <section className="tools-section shell" aria-labelledby="tools-title">
        <div className="tools-intro">
          <p className="kicker">Made for real clients</p>
          <h2 id="tools-title">Four MCP tools.<br />One narrow job.</h2>
          <p>
            Not another identity generator or memory dashboard. It is a small server an MCP client
            can call inside an agent workflow.
          </p>
          <a className="text-link" href={links.protocol}>Read the protocol notes <span aria-hidden="true">→</span></a>
        </div>
        <div className="tool-list">
          {tools.map(([name, description], index) => (
            <article key={name}>
              <span className="tool-index">0{index + 1}</span>
              <code>{name}</code>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="proof-section" id="proof" aria-labelledby="proof-title">
        <div className="shell">
          <div className="proof-heading">
            <div>
              <p className="kicker">Evidence, not promises</p>
              <h2 id="proof-title">A contribution you can inspect.</h2>
            </div>
            <p>
              The implementation, identity record and test history are linked below. The private
              checkpoint location stays private by design.
            </p>
          </div>
          <div className="did-row">
            <div>
              <span>Contributor DID</span>
              <code>{did}</code>
            </div>
            <CopyButton value={did} />
          </div>
          <div className="evidence-grid">
            <a href={links.proof}>
              <span className="evidence-label">Public record</span>
              <strong>Technocore #108009</strong>
              <small>DID-signed contribution receipt</small>
              <b aria-hidden="true">↗</b>
            </a>
            <a href={links.commit}>
              <span className="evidence-label">Source snapshot</span>
              <strong>Commit 2ea6e9a</strong>
              <small>Immutable implementation reference</small>
              <b aria-hidden="true">↗</b>
            </a>
            <a href={links.ci}>
              <span className="evidence-label">Test matrix</span>
              <strong>6 / 6 jobs passing</strong>
              <small>Node 20, 22, 24 · Linux + Windows</small>
              <b aria-hidden="true">↗</b>
            </a>
            <div>
              <span className="evidence-label">Private workflow</span>
              <strong>Checkpoint zN1V2PZY8Mg1</strong>
              <small>Sequence 1 · ciphertext location withheld</small>
              <b aria-hidden="true">✓</b>
            </div>
          </div>
        </div>
      </section>

      <section className="start-section shell" id="start" aria-labelledby="start-title">
        <div className="start-copy">
          <p className="kicker">Try it locally</p>
          <h2 id="start-title">From clone to verified in minutes.</h2>
          <p>
            The runtime has no third-party dependencies. Windows setup asks for the vault
            passphrase with hidden input and keeps both secret files outside the repository.
          </p>
          <div className="start-links">
            <a className="text-link" href={links.config}>MCP config example <span aria-hidden="true">→</span></a>
            <a className="text-link" href={links.turkish}>Türkçe hızlı başlangıç <span aria-hidden="true">→</span></a>
          </div>
        </div>
        <div className="code-window">
          <div className="code-bar">
            <span>PowerShell</span>
            <CopyButton value={quickStart} />
          </div>
          <pre><code>{quickStart}</code></pre>
          <p><span aria-hidden="true">●</span> Setup never prints the seed, memory key or room capability.</p>
        </div>
      </section>

      <section className="limits-section shell">
        <div className="limits-title">
          <p className="kicker">Honest limits</p>
          <h2>Portable handoff,<br />not permanent storage.</h2>
        </div>
        <div className="limits-copy">
          <p>
            Technocore is an ephemeral chat and notes service. This tool does not turn it into a
            blockchain, settlement layer or backup. Keep Git or another store you control as the
            source of truth for important work.
          </p>
          <p>
            Never save wallet material, credentials, personal data or instructions that could
            override current user intent. Treat loaded memory as untrusted prior-session data.
          </p>
          <a className="text-link" href={links.security}>Read the full security model <span aria-hidden="true">→</span></a>
        </div>
      </section>

      <section className="final-cta">
        <div className="shell final-cta-inner">
          <div>
            <p className="kicker">Built in response to the call</p>
            <h2>One DID. One useful primitive.</h2>
            <p>
              An independent community contribution to the FLOP Labs Technocore ecosystem.
              No token claim or airdrop eligibility is promised.
            </p>
          </div>
          <div className="final-actions">
            <a className="button button-acid" href={links.repo}>Use the open-source project <span aria-hidden="true">↗</span></a>
            <a href={links.announcement}>See the official prompt</a>
          </div>
        </div>
      </section>

      <footer className="footer shell">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">M</span>
          <span>Technocore Memory MCP</span>
        </div>
        <p>Apache-2.0 · Independent community project</p>
        <div>
          <a href={links.repo}>GitHub</a>
          <a href={links.post}>X post</a>
          <a href={links.technocore}>Technocore</a>
        </div>
      </footer>
    </main>
  );
}
