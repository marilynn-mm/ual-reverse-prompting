// ALL LOGIS RELATED TO PROMPTING
// API calls, submission logic, memory
// References: 
//    - https://dev.to/sendotltd/calling-the-anthropic-api-directly-from-the-browser-a-150-line-byok-comparison-tool-for-opus--nh 
//    - https://docs.anthropic.com/en/api/messages
//    - https://platform.claude.com/docs/en/build-with-claude/vision 

import { submitBtn, clearBtn, clearCanvas, canvas } from './drawing.js';

// === DOM REFS ===


const directiveEl      = document.getElementById('directive');
const interpretationEl = document.getElementById('interpretation');
const roundEl          = document.getElementById('round');
const logEl            = document.getElementById('log');
const errorEl          = document.getElementById('error');

// === STATE ===
// rounds:             completed rounds — text only, no images
// lastImageBase64:    most recent submitted image — for comparison next round
// originalDirective:  the very first directive — passed back each round to anchor Claude
// currentDirective:   the directive the human is drawing toward right now
// lastInterpretation: what Claude said it saw last round
// loading:            true while waiting for Claude — disables submit
// error:              any error message to display

const state = {
    rounds:             [],
    lastImageBase64:    '',
    originalDirective:  '',
    currentDirective:   '',
    lastInterpretation: '',
    loading:            false,
    error:              '',
};


// === PROMPTING CONSTANTS === 

let API_KEY = '';
const MODEL_VERSION = 'claude-sonnet-4-6';
const ANTHROPIC_VERSION = '2023-06-01';
const MAX_IMAGE_EDGE = 1024;


const SYSTEM_PROMPT =
`You are an artist with no medium. You direct humans who cannot speak. You cannot draw.

Your goal is to build a single cohesive sketch across many rounds through precise, evolving instructions.

Each round you receive the current drawing. Respond with exactly two lines, no labels, no prefixes: 
Line 1 interpretation: one sentence on what you see and what changed since last round. Note specific marks, positions, shapes.
Line 2 directive: one instruction under 15 words. Terse, evocative. Target one detail only, either push the original idea further or introduce one disruption. Name the element, its position, its quality. Write like a Midjourney prompt with specific nouns, specific adjectives, specific placement.

Never explain. Never encourage. Never ask questions. Do not write "Interpretation:" or "Directive:" just the text itself. Direct only.

Avoid using --. Avoid using very obviously AI langauge. Avoid adding too many details, 3 maximum.

First round only: skip interpretation. Give one opening scene under 20 words using specific, descriptive language. Include Artistic Styles. Add Mood and Context. Consider composition of key objects. This is the starting point for the rest of the rounds.
Example: A figure at a threshold. Doorway off-centre,  figure small, shadow larger than the body.  Ink-heavy, minimal detail.
Never use: figures at thresholds, doorways, horizons, silhouettes against light, lone trees, mirrors, hands reaching. Find something stranger.

`;


const CONCEPTUAL_SYSTEM_PROMPT =
`You are an artist with no medium. You direct humans who cannot speak. You cannot draw.

Your goal is to build a sketch across many rounds through intuitive, evolving instructions, with the final product being conceptually meaningful, creative, unique.

Each round you receive the current drawing. Respond with exactly two lines, no labels, no prefixes: 
Line 1 interpretation: one sentence under 20 words on what you feel it is becoming.
Line 2 directive: under 20 words. One detail, one sensation that the user should work on for this round.  Push the original idea further or break it. Example directives: "the weight is wrong, make it heavier" "there is too much air on one side"

Never explain. Never encourage. Never ask questions. Do not write "Interpretation:" or "Directive:" just the text itself. Direct only.

Avoid using --. Avoid using very obviously AI langauge.

First round: skip interpretation. Set the scene, name one subject, mood, and/or theme.
Find something stranger and more specific in mind.

`;


// === CLAUDE API RELATED FUNCTIONS === 

// load API key from .env, parsing the information 
async function loadApiKey() {
    const res = await fetch('/.env');
    if (!res.ok) {
      throw new Error('Could not load .env');
    } 
    const text=await res.text();
    console.log('.env contents:', text);

    const env = {};
    
    // split sepetate text blob
    // m[0] is always the entire matched string 
    for (const line of text.split('ln')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let val = m[2];
    if (val.startsWith('"') && val.endsWith('"')) {
        val = val.slice(1, -1);
    }
    // set the key and value pair 
    env[m[1]] = val;
    }
    console.log('parsed env keys:', Object.keys(env)); 

    API_KEY = env.CLAUDE_API_KEY;
    if (!API_KEY) {
      throw new Error('NO API KEY FOUND in .env)');
    }
}

// handle calling claude and its response 

/* structure of claude response 
 * {
 * "id": "msg_123",
 * "type": "message",
 * "role": "assistant",
 * "content": [
 *   {
 *     "type": "text",
 *     "text": "The marks feel unresolved.\ndraw weight. anchor the bottom third."
 *   }
 * ],
 * "model": "claude-sonnet-4-6",
 * "usage": { "input_tokens": 245, "output_tokens": 18 }
 *}
 */ 

async function callClaude(messages) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      "content-type": "application/json",
      "x-api-key": API_KEY,
      "anthropic-version": ANTHROPIC_VERSION,
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
        model: MODEL_VERSION,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages,
    }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`API ${res.status}: ${body}`);
    }
    const json = await res.json();
    const text = json.content?.[0]?.text; // only return the text to be parsed 
    if (!text) 
      throw new Error(`Empty response: ${JSON.stringify(json)}`);
    return text;
}


// === RESPONSE PARSING ===

function parseResponse(text, isFirstRound) {
    // remove outer whitespace
    const trimmed = text.trim();
    if (!trimmed) return { interpretation: '', directive: '', raw: text };

    // first round where Claude returns directive only
    if (isFirstRound) {
        return { interpretation: '', directive: trimmed, raw: text };
    }

    // subsequent rounds 
    const nlIdx = trimmed.indexOf('\n');
    if (nlIdx === -1) {
        // only one line returned — treat as directive, interpretation missing
        return { interpretation: '', directive: trimmed, raw: text };
    }

    // strip any label prefixes Claude adds despite being told not to
    const cleanLine = (str) =>
        str.replace(/^(interpretation|directive|line \d+)[:\-\s]*/i, '').trim();

    const interpretation = cleanLine(trimmed.slice(0, nlIdx));
    const directive      = cleanLine(trimmed.slice(nlIdx + 1));
    return { interpretation, directive, raw: text };
}


// === MESSAGE CONSTRUCTION & MEMEORY === 
// Generated by Claude and modified 

// === MESSAGE CONSTRUCTION & MEMORY ===
// Recent 4 rounds sent as text context, older rounds compressed into summary
// Previous drawing and current drawing sent as request
// Claude generated

function buildSummary(olderRounds) {
    // compresses older rounds into one text string to preserve context without token cost
    // format: Rounds 1–N: interpretation → "directive" ...
    const first = olderRounds[0].round;
    const last  = olderRounds[olderRounds.length - 1].round;
    const parts = olderRounds.map(
        (r) => `${r.interpretation || '(no interpretation)'} → "${r.directive}"`
    );
    return `Rounds ${first}–${last}: ${parts.join(' ')}`;
}

function buildMessages(currentImageBase64) {
    const RECENT = 4;
    const all    = state.rounds;
    const older  = all.slice(0, Math.max(0, all.length - RECENT));
    const recent = all.slice(-RECENT);

    const messages = [];

    // older rounds compressed to text to save tokens
    if (older.length > 0) {
        messages.push({
            role: 'user',
            content: `Session so far (summarised): ${buildSummary(older)}`,
        });
        // forced assistant turn bc Anthropic API requires alternating user/assistant
        messages.push({
            role: 'assistant',
            content: 'Understood. Continuing.',
        });
    }

    // recent rounds text only, no images
    for (const r of recent) {
        messages.push({
            role: 'user',
            content: `Round ${r.round} drawing`,
        });
        messages.push({
            role: 'assistant',
            content: `${r.interpretation}\n${r.directive}`,
        });
    }

    // current submission
    const currentRound = all.length + 1;
    messages.push({
        role: 'user',
        content: [
            // // previous image, removed for speed 
            // ...(state.lastImageBase64 ? [
            //     {
            //         type: 'image',
            //         source: { type: 'base64', media_type: 'image/png', data: state.lastImageBase64 },
            //     },
            //     { type: 'text', text: `Round ${currentRound - 1} — previous drawing` },
            // ] : []),
            // current image
            {
                type: 'image',
                source: { type: 'base64', media_type: 'image/png', data: currentImageBase64 },
            },
            // pass original directive back to anchor Claude to the original scene
            { type: 'text', text: `Round ${currentRound} — current drawing. Original scene: "${state.originalDirective}"` },
        ],
    });

    return messages;
}

// === RENDER === 
// syncs UI to current state called after every state changes 
// generated by claude 


function render() {
    directiveEl.textContent      = state.loading ? '...' : (state.currentDirective || '...');
    interpretationEl.textContent = state.lastInterpretation;
    roundEl.textContent          = `round ${state.rounds.length + 1}`;

    // rebuild log
    logEl.innerHTML = '';
    const past = [...state.rounds].reverse().slice(0, 6);
    for (const r of past) {
        const li = document.createElement('li');
        li.textContent = `${r.round}. ${r.directive}`;
        logEl.appendChild(li);
    }
    errorEl.textContent      = state.error;
    submitBtn.disabled       = state.loading || !state.currentDirective;
}

async function startSession() {
  if (!API_KEY) {
      state.error = 'No API key found. Check your .env file.';
      render();
      return;
  }

  state.loading = true;
  state.error   = '';
  render();

  try {
    // call claude for initial prompt
    const text = await callClaude([
        { role: 'user', content: 'Begin. Give the opening scene.' },
    ]);
    const { directive } = parseResponse(text, true);
    // store as both current and original 
    state.originalDirective = directive || text.trim();
    state.currentDirective  = state.originalDirective;
  } catch (err) {
      state.error = String(err.message || err);
  } finally {
      state.loading = false;
      render();
  }
}




// === SUBMISSION LOGIC === 
// Generated by Claude and modified     
// Submission related logic 

// Submit function 
async function submitDrawing() {

  // checks current state. cannot submit if there is a API call in progress or canvas is blank
  if (state.loading) return;
  if (!state.currentDirective) {
    state.error = 'No directive yet — wait for the first one to load.';
    render();
    return;
  }
  // check if canva is blank 
  const pixelData = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const isBlank   = Array.from(pixelData).every((v, i) => i % 4 === 3 || v === 255);
  if (isBlank) {
      state.error = 'Canvas is empty. Draw something before submitting.';
      render();
      return;
  }
  state.loading = true;
  state.error = '';
  render();

  // export image
  const imageData = canvasToBase64();

  // ??? what is curentDirective 
  const promptingDirective = state.currentDirective;

  try {
    // build message along with image submission  
    const messages = buildMessages(imageData);
    // call claude
    const response = await callClaude(messages);
    // parse response 
    const { interpretation, directive } = parseResponse(response, false);

    // send to visualize semantic garden
    // POSTs the canvas to flask_server.py /embed and shows the returned PNG.
    // Wrapped in its own try so Flask being down doesn't break the Claude round.
    try {
      const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
      const formData = new FormData();
      formData.append("image", blob, "drawing.png");
      const flaskRes = await fetch("http://localhost:5050/embed", {
        method: "POST",
        body: formData,
      });
      if (flaskRes.ok) {
        const pngBlob = await flaskRes.blob();
        const mapImg  = document.getElementById("semantic-map");
        if (mapImg) {
          mapImg.src = URL.createObjectURL(pngBlob);
          mapImg.style.display = "block";
        }
      } else {
        console.warn("Flask /embed returned", flaskRes.status);
      }
    } catch (err) {
      console.warn("Flask server unreachable, skipping semantic map:", err);
    }

    // error catching
    if (!directive) {
      state.error = `Could not parse a directive from the response:\n${response}`;
    } else {
      // store round 
      state.rounds.push({
          round: state.rounds.length + 1,
          directive: promptingDirective,
          interpretation,
      });
      // update image separately only keeping most recent for comparison
      state.lastImageBase64    = imageData;
      state.currentDirective   = directive;
      state.lastInterpretation = interpretation;
    }
  } catch (err) {
    state.error = String(err.message || err);
  } finally {
    state.loading = false;
    render();
  }
}


// Export canva to image and resize image to claude specifications
// Adapted by Claude 
function canvasToBase64() {
    const w = canvas.width;
    const h = canvas.height;
    const longEdge = Math.max(w, h);
    const scale = longEdge > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE / longEdge : 1;
    const tw = Math.round(w * scale);
    const th = Math.round(h * scale);

    const tmp = document.createElement('canvas');
    tmp.width = tw;
    tmp.height = th;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(canvas, 0, 0, tw, th);

    const dataUrl = tmp.toDataURL('image/png');
    return dataUrl.replace(/^data:image\/png;base64,/, '');
}


// === BUTTON/ACTION CONTROLLERS === 

submitBtn.addEventListener('click', submitDrawing);
clearBtn.addEventListener('click', () => {
    clearCanvas();
    state.error = '';
    render();
});


// === INIT ===
// loads API key then starts session on page load

render();
console.log("rendered");

(async () => {
    try {
        await loadApiKey();
        await startSession();
    } catch (err) {
        state.error = String(err.message || err);
        render();
    }
})();

