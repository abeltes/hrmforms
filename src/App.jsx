import './App.css'


const formsJnlp = "jnlps://apps.greenhill.local/forms/frmservlet?config=nemes";
const button1option = "Form1";
const button2option = "Form2";
const button1logonUser = "ibamop";
const button2logonUser = "ibamop";

//const formsJnlp = "jnlp://hrms-web-aade.athens.intrasoft-intl.private/forms/frmservlet?config=hrmweb";
//const button1option = "HRMMNT_PARAMMOD";
//const button2option = "HRMMNT_MODBYFIELDS";
//const button1logonUser = "hrmsuser";
//const button2logonUser = "hrmsuser";


const CONNECT_TIMEOUT = 20000;
const SHORT_CONNECT_TIMEOUT = 1500;
const SESSION_TIMEOUT = 3000;
const SHORT_SESSION_TIMEOUT = 1000;
const POLL_INTERVAL = 1000;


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

// Single connection attempt: calls connectToServer once and waits for
// the WebSocket to reach OPEN (1) or CLOSED (>=2) state, or times out.
function attemptConnect(timeoutMs) {
  return new Promise((resolve) => {
    if (isConnectionOpen()) {
      resolve(true);
      return;
    }

    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearInterval(poller);
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);

    try {
      window.frmwebsocketjsi.connectToServer(30811);
    } catch {
      finish(false);
      return;
    }

    const poller = setInterval(() => {
      try {
        const status = window.frmwebsocketjsi.getConnectionStatus();
        if (status === 1) finish(true);       // OPEN
        else if (status >= 2) finish(false);  // CLOSING or CLOSED
      } catch {
        // websocket is null (library sets it to null in onclose)
        finish(false);
      }
    }, 50);
  });
}

async function checkForConnection() {
  return attemptConnect(SHORT_CONNECT_TIMEOUT);
}

async function waitForConnection(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    if (await attemptConnect(Math.min(SHORT_CONNECT_TIMEOUT, remaining))) {
      return true;
    }
    // Close any lingering CONNECTING socket before retrying
    try { window.frmwebsocketjsi.closeSession(); } catch {}
    console.log("ws not ready, retrying...");
    const sleepTime = Math.min(POLL_INTERVAL, deadline - Date.now());
    if (sleepTime > 0) await sleep(sleepTime);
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

async function handleButtonClick(event, option, logonUser) {
  const jsi = window.frmwebsocketjsi;

  if (!(await checkForConnection())) {
    
    // Step 1: Launch Oracle Forms application if no websocket connection listener is up
    /*
    const url =
      formsJnlp +
      encodeURIComponent(option) +
      "+jwt=" +
      encodeURIComponent(logonUser);
      */
    const url = formsJnlp; 
    window.open(url);

      // Step 2: Try to establish connection to the newly opened forms app within 10 seconds
    if (!(await waitForConnection(CONNECT_TIMEOUT))) {
      alert("Error: Could not establish Connection on port 30811 after jnlp call");
      return;
    }

  } 

  // Step 3: Begin session within 1 second
  if (!(await waitForSession(SHORT_SESSION_TIMEOUT))) {
    alert("Error: Could not establish session with Oracle Forms, but connection was up");
    return;
  }    
  
  // Step 4a: Send the user
  jsi.raiseEvent("USER", logonUser);
  console.log("raiseEvent sent:", "USER", logonUser);

  // Step 4: Send the event
  jsi.raiseEvent(event, option);
  console.log("raiseEvent sent:", event, option);

  // Step 5: Close session
  jsi.closeSession();

}

function App() {
  return (
    <div>
      <h1>HRM Forms</h1>
      <button onClick={() => handleButtonClick("MENU", button1option, button1logonUser)}>Button One</button>
      <button onClick={() => handleButtonClick("MENU", button2option, button2logonUser)}>Button Two</button>
      <br /><br />
      <button onClick={() => handleButtonClick("KSOUT", "end", "ego")}>KSOUT</button>
    </div>
  )
}

export default App
