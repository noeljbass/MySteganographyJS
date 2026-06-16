const imageInput = document.querySelector('#imageInput');
const previewCanvas = document.querySelector('#previewCanvas');
const messageInput = document.querySelector('#messageInput');
const decodedOutput = document.querySelector('#decodedOutput');
const encodeButton = document.querySelector('#encodeButton');
const decodeButton = document.querySelector('#decodeButton');
const downloadLink = document.querySelector('#downloadLink');
const imageMeta = document.querySelector('#imageMeta');
const statusBox = document.querySelector('#status');
const capacityStat = document.querySelector('#capacityStat');
const payloadStat = document.querySelector('#payloadStat');
const matrixCanvas = document.querySelector('#matrixRain');

const ctx = previewCanvas.getContext('2d', { willReadFrequently: true });
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let loadedImageData = null;

function setStatus(message, isError = false) {
    statusBox.textContent = message;
    statusBox.classList.toggle('error', isError);
}

function byteLengthPrefix(length) {
    return [(length >>> 24) & 255, (length >>> 16) & 255, (length >>> 8) & 255, length & 255];
}

function readLength(bytes) {
    return ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
}

function channelFor(index, x, y, width, height) {
    return (index * 7 + x * 3 + y * 5 + width + height) % 3;
}

function positiveModulo(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
}

function fibonacciPixels(width, height, needed) {
    const seen = new Set();
    const points = [];
    const centerX = Math.floor(width * 0.37);
    const centerY = Math.floor(height * 0.41);
    const scale = Math.max(1, Math.min(width, height) / 24);
    let a = 1;
    let b = 1;
    let step = 0;
    const maxAttempts = Math.max(width * height * 3, needed * 100);

    while (points.length < needed && step < maxAttempts) {
        const fib = step < 2 ? 1 : a + b;
        if (step >= 2) {
            a = b;
            b = fib;
        }

        const angle = step * 2.399963229728653;
        const radius = Math.sqrt(fib) * scale;
        const x = positiveModulo(Math.round(centerX + Math.cos(angle) * radius), width);
        const y = positiveModulo(Math.round(centerY + Math.sin(angle) * radius), height);
        const key = `${x},${y}`;

        if (!seen.has(key)) {
            seen.add(key);
            points.push({ x, y });
        }
        step += 1;
    }

    if (points.length < needed) {
        for (let y = 0; y < height && points.length < needed; y += 1) {
            for (let x = 0; x < width && points.length < needed; x += 1) {
                const key = `${x},${y}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    points.push({ x, y });
                }
            }
        }
    }

    return points;
}

function currentImageData() {
    if (!loadedImageData) throw new Error('Load an image first.');
    return ctx.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
}

function updateCapacity() {
    const capacity = loadedImageData ? Math.max(0, loadedImageData.width * loadedImageData.height - 4) : 0;
    capacityStat.textContent = capacity.toLocaleString();
    payloadStat.textContent = encoder.encode(messageInput.value).length.toLocaleString();
}

function drawLoadedImage(file) {
    const img = new Image();
    img.onload = () => {
        previewCanvas.width = img.naturalWidth;
        previewCanvas.height = img.naturalHeight;
        ctx.drawImage(img, 0, 0);
        loadedImageData = ctx.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
        imageMeta.textContent = `${file.name} // ${img.naturalWidth} × ${img.naturalHeight}px // ${file.type || 'image'}`;
        setStatus('Image loaded. Ready to hide or read a message.');
        downloadLink.removeAttribute('href');
        downloadLink.setAttribute('aria-disabled', 'true');
        updateCapacity();
    };
    img.onerror = () => setStatus('Unable to read this image. Try a PNG or BMP file.', true);
    img.src = URL.createObjectURL(file);
}

function encodeMessage() {
    try {
        const base = currentImageData();
        const payload = Array.from(encoder.encode(messageInput.value));
        const bytes = [...byteLengthPrefix(payload.length), ...payload];
        if (bytes.length > base.width * base.height) throw new Error('Message is too large for this image.');

        const points = fibonacciPixels(base.width, base.height, bytes.length);
        bytes.forEach((byte, index) => {
            const { x, y } = points[index];
            const offset = (y * base.width + x) * 4;
            const channel = channelFor(index, x, y, base.width, base.height);
            base.data[offset + channel] = byte;
        });

        ctx.putImageData(base, 0, 0);
        loadedImageData = base;
        downloadLink.href = previewCanvas.toDataURL('image/png');
        downloadLink.setAttribute('download', 'stego-fibonacci.png');
        downloadLink.setAttribute('aria-disabled', 'false');
        setStatus(`Hidden ${payload.length.toLocaleString()} bytes across a Fibonacci spiral.`);
    } catch (error) {
        setStatus(error.message, true);
    }
}

function decodeMessage() {
    try {
        const data = currentImageData();
        const headerPoints = fibonacciPixels(data.width, data.height, 4);
        const header = headerPoints.map(({ x, y }, index) => {
            const offset = (y * data.width + x) * 4;
            return data.data[offset + channelFor(index, x, y, data.width, data.height)];
        });
        const length = readLength(header);
        if (length > data.width * data.height - 4) throw new Error('No valid Fibonacci payload was found.');

        const points = fibonacciPixels(data.width, data.height, length + 4).slice(4);
        const payload = points.map(({ x, y }, index) => {
            const realIndex = index + 4;
            const offset = (y * data.width + x) * 4;
            return data.data[offset + channelFor(realIndex, x, y, data.width, data.height)];
        });
        decodedOutput.value = decoder.decode(new Uint8Array(payload));
        setStatus(`Decoded ${length.toLocaleString()} bytes from the image.`);
    } catch (error) {
        setStatus(error.message, true);
    }
}

function startMatrixRain() {
    const rainCtx = matrixCanvas.getContext('2d');
    const glyphs = '01◆◇<>[]{}$#@FIBONACCI';
    let columns = [];

    function resize() {
        matrixCanvas.width = window.innerWidth;
        matrixCanvas.height = window.innerHeight;
        columns = Array.from({ length: Math.ceil(matrixCanvas.width / 18) }, () => Math.random() * -100);
    }

    function tick() {
        rainCtx.fillStyle = 'rgba(2, 5, 3, 0.16)';
        rainCtx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
        rainCtx.fillStyle = '#00ff88';
        rainCtx.font = '16px monospace';
        columns.forEach((y, x) => {
            const text = glyphs[Math.floor(Math.random() * glyphs.length)];
            rainCtx.fillText(text, x * 18, y);
            columns[x] = y > matrixCanvas.height + Math.random() * 1000 ? 0 : y + 18;
        });
        requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener('resize', resize);
    tick();
}

imageInput.addEventListener('change', (event) => {
    const [file] = event.target.files;
    if (file) drawLoadedImage(file);
});
messageInput.addEventListener('input', updateCapacity);
encodeButton.addEventListener('click', encodeMessage);
decodeButton.addEventListener('click', decodeMessage);
startMatrixRain();