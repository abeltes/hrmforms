import './App.css'

const formsJnlp = "jnlps://apps.greenhill.local/forms/frmservlet?config=nemes&otherparams=gotoform=";
const button1option = "HRMMNT_PARAMMOD";
const button2option = "HRMMNT_MODBYFIELDS";
const button1logonUser = "hrmsuser";
const button2logonUser = "hrmsuser";

const CONNECT_TIMEOUT = 10000;
const SESSION_TIMEOUT = 3000;
const POLL_INTERVAL = 500;
const PING_INTERVAL = 2000;

let pingCounter = 0;
let pingTimer = null;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isConnectionOpen() {
  try {
    return window.frmwebsocketjsi.getConnectionStatus() === 1;
  } catch {
    return false;
  }
}

async function waitForConnection(timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (isConnectionOpen()) return true;
    try {
      window.frmwebsocketjsi.connectToServer(30811);
    } catch {
      // server not ready yet
    }
    await sleep(POLL_INTERVAL);
  }
  return false;
}

async function waitForSession(timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const result = window.frmwebsocketjsi.beginSession("FormsSession");
      if (result === 1) return true;
    } catch {
      // websocket not ready yet
    }
    await sleep(POLL_INTERVAL);
  }
  return false;
}

async function handleButtonClick(option, logonUser) {
  const jsi = window.frmwebsocketjsi;

  // Step 1 & 2: If already connected, just send the event
  if (isConnectionOpen()) {
    jsi.raiseEvent("MENU", option);
    console.log("raiseEvent sent: MENU", option);
    return;
  }

  // Step 3.1: Launch Oracle Forms application
  const url =
    formsJnlp +
    encodeURIComponent(option) +
    "+jwt=" +
    encodeURIComponent(logonUser);
  window.open(url);

  // Step 3.2: Connect and wait up to 7 seconds
  if (!(await waitForConnection(CONNECT_TIMEOUT))) {
    alert("Error: Could not connect to Oracle Forms application. Please ensure the application is running.");
    return;
  }

  // Step 3.3: Begin session and wait up to 3 seconds
  if (!(await waitForSession(SESSION_TIMEOUT))) {
    alert("Error: Could not establish session with Oracle Forms application.");
    return;
  }

  // Step 3.4: Send the event
  jsi.raiseEvent("MENU", option);
  console.log("raiseEvent sent: MENU", option);

  // Step 3.5: Start repeating PING timer
  if (pingTimer) clearInterval(pingTimer);
  pingCounter = 0;
  pingTimer = setInterval(() => {
    if (!isConnectionOpen()) {
      console.log("WebSocket no longer open, stopping PING timer");
      clearInterval(pingTimer);
      pingTimer = null;
      return;
    }
    pingCounter++;
    jsi.raiseEvent("PING", String(pingCounter));
    console.log("raiseEvent sent: PING", pingCounter);
  }, PING_INTERVAL);
}

function App() {
  return (
    <div>
      <h1>HRM Forms</h1>
      <button onClick={() => handleButtonClick(button1option, button1logonUser)}>Button One</button>
      <button onClick={() => handleButtonClick(button2option, button2logonUser)}>Button Two</button>
      <br /><br />
      <button onClick={() => { window.frmwebsocketjsi.raiseEvent("KSOUT", "end"); console.log("raiseEvent sent: KSOUT end"); }}>KSOUT</button>
    </div>
  )
}

export default App
