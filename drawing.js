// Reference: https://www.geeksforgeeks.org/javascript/build-a-drawing-app-using-javascript/

// DOM refs... saving the html elements as elements to be referenced
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const directiveEl = document.getElementById('directive');
const interpretationEl = document.getElementById('interpretation');
const roundEl = document.getElementById('round');
const logEl = document.getElementById('log');
const errorEl = document.getElementById('error');

// clickable 
const submitBtn = document.getElementById('submit');
const clearBtn = document.getElementById('clear');
const toolBtns = document.querySelectorAll(".tool");
const fillColor = document.querySelector("#fill-color");
const sizeSlider = document.querySelector("#size-slider");
const colorBtns = document.querySelectorAll(".colors .option");
const colorPicker = document.querySelector("#color-picker");



//global variabels wiht default values
let prevMouseX, prevMouseY, snapshot,
    isDrawing = false,
    selectedTool = "brush",
    brushWidth = 5,
    selectedColor = "#000";

// setting background 
const setCanvasBackground = () => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
}


// load elements 
window.addEventListener("load", () => {
    setCanvasBackground();
});


// converts click coordinates from display-space into internal drawing-space so strokes land correctly.
function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
}


// various draw functions 

const drawRect = (e) => {
    const p = canvasPos(e);
    const width = prevMouseX - p.x;
    const height = prevMouseY - p.y;
    if (!fillColor.checked) {
        return ctx.strokeRect(p.x, p.y, width, height);
    }
    ctx.fillRect(p.x, p.y, width, height);
}

const drawCircle = (e) => {
    const p = canvasPos(e);
    ctx.beginPath();
    let radius = Math.sqrt(Math.pow((prevMouseX - p.x), 2)
        + Math.pow((prevMouseY - p.y), 2));
    ctx.arc(prevMouseX, prevMouseY, radius, 0, 2 * Math.PI);
    fillColor.checked ? ctx.fill() : ctx.stroke();
}

const drawTriangle = (e) => {
    const p = canvasPos(e);
    ctx.beginPath();
    ctx.moveTo(prevMouseX, prevMouseY);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(prevMouseX * 2 - p.x, p.y);
    ctx.closePath();
    fillColor.checked ? ctx.fill() : ctx.stroke();
}

const drawSquare = (e) => {
    const p = canvasPos(e);
    const sideLength = Math.abs(prevMouseX - p.x);
    ctx.beginPath();
    ctx.rect(p.x, p.y, sideLength, sideLength);
    fillColor.checked ? ctx.fill() : ctx.stroke();
}

const drawHexagon = (e) => {
    const p = canvasPos(e);
    const sideLength = Math.abs(prevMouseX - p.x);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const angle = (2 * Math.PI / 6) * i;
        const x = p.x + sideLength * Math.cos(angle);
        const y = p.y + sideLength * Math.sin(angle);
        ctx.lineTo(x, y);
    }
    ctx.closePath();
    fillColor.checked ? ctx.fill() : ctx.stroke();
}

const drawPentagon = (e) => {
    const p = canvasPos(e);
    const sideLength = Math.abs(prevMouseX - p.x);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
        const angle = (2 * Math.PI / 5) * i - Math.PI / 2;
        const x = p.x + sideLength * Math.cos(angle);
        const y = p.y + sideLength * Math.sin(angle);
        ctx.lineTo(x, y);
    }
    ctx.closePath();
    fillColor.checked ? ctx.fill() : ctx.stroke();
}

const drawLine = (e) => {
    const p = canvasPos(e);
    ctx.beginPath();
    ctx.moveTo(prevMouseX, prevMouseY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
}

const drawArrow = (e) => {
    const p = canvasPos(e);
    const headLength = 10;
    const angle = Math.atan2(p.y - prevMouseY, p.x - prevMouseX);
    ctx.beginPath();
    ctx.moveTo(prevMouseX, prevMouseY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - headLength * Math.cos(angle - Math.PI / 6),
               p.y - headLength * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(p.x - headLength * Math.cos(angle + Math.PI / 6),
               p.y - headLength * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
}

const startDraw = (e) => {
    isDrawing = true;
    const p = canvasPos(e);
    prevMouseX = p.x;
    prevMouseY = p.y;
    ctx.beginPath();
    ctx.lineWidth = brushWidth;
    ctx.strokeStyle = selectedColor;
    ctx.fillStyle = selectedColor;
    snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
}

const drawing = (e) => {
    if (!isDrawing) return;
    ctx.putImageData(snapshot, 0, 0);
    const p = canvasPos(e);

    if (selectedTool === "brush" || selectedTool === "eraser") {
        ctx.strokeStyle = selectedTool === "eraser" ? "#fff" : selectedColor;
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    } else if (selectedTool === "rectangle") {
        drawRect(e);
    } else if (selectedTool === "circle") {
        drawCircle(e);
    } else if (selectedTool === "triangle") {
        drawTriangle(e);
    } else if (selectedTool === "square") {
        drawSquare(e);
    } else if (selectedTool === "hexagon") {
        drawHexagon(e);
    } else if (selectedTool === "pentagon") {
        drawPentagon(e);
    } else if (selectedTool === "line") {
        drawLine(e);
    } else if (selectedTool === "arrow") {
        drawArrow(e);
    }
}

// button actions

canvas.addEventListener('pointerdown', startDraw);
canvas.addEventListener('pointermove', drawing);
canvas.addEventListener('pointerup', () => { isDrawing = false; });
canvas.addEventListener('pointercancel', () => { isDrawing = false; });


toolBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelector(".options .active")
        .classList.remove("active");
        btn.classList.add("active");
        selectedTool = btn.id;
        console.log(selectedTool);
    });
});

sizeSlider.addEventListener("change", () => {
    brushWidth = sizeSlider.value;
});


colorBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelector(".options .selected")
        .classList.remove("selected");
        btn.classList.add("selected"); 
        selectedColor = window.getComputedStyle(btn)
        .getPropertyValue("background-color");
    });
});

colorPicker.addEventListener("change", () => {
    colorPicker.parentElement.style.background = 
    colorPicker.value;
    colorPicker.parentElement.click();
});


clearBtn.addEventListener("click", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    setCanvasBackground();
});




// checking by pixel if canvas is blank
function isCanvasBlank() {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < data.length; i += 4) {
    if (data[i] !== 255 || data[i+1] !== 255 || data[i+2] !== 255) return false;
    }
    return true;
}


// Claude Code generated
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





// button actions 
// submitBtn.addEventListener('click', submitDrawing);
// clearBtn.addEventListener('click', () => {
//     clearCanvas();
//     state.error = '';
//     render();
// });


// console.log("hello");
// render();
// console.log("rendered");
// (async () => {
//     // console.log("async");
//     try {
//     // console.log("try");
//     await loadApiKey();
//     await startSession();
//     } catch (err) {
//     state.error = String(err.message || err);
//     render();
//     }}
// )();




