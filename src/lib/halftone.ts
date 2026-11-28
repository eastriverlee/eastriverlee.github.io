type InkPlate = {
	cosine: number;
	sine: number;
	shiftX: number;
	shiftY: number;
	transmission: readonly [number, number, number];
};

function createInkPlate(
	angle: number,
	shiftX: number,
	shiftY: number,
	transmission: InkPlate['transmission']
): InkPlate {
	const radians = angle * Math.PI / 180;
	return { cosine: Math.cos(radians), sine: Math.sin(radians), shiftX, shiftY, transmission };
}

const cyan = createInkPlate(15, 0.12, 0.04, [0.04, 0.69, 0.93]);
const magenta = createInkPlate(75, -0.1, 0.08, [0.94, 0.035, 0.54]);
const yellow = createInkPlate(0, 0.04, -0.12, [0.99, 0.94, 0.045]);
const black = createInkPlate(45, 0, 0, [0.09, 0.09, 0.09]);
const inkPlates = [cyan, magenta, yellow, black];
const whitePoint = 248;

const coverageAtCellEdge = Math.PI / 4;
const dotRadii = Float32Array.from({ length: 256 }, (_, level) => {
	const coverage = level / 255;
	if (coverage <= coverageAtCellEdge) return Math.sqrt(coverage / Math.PI);
	return Math.sqrt(0.5 - 0.25 * Math.sqrt((1 - coverage) / (1 - coverageAtCellEdge)));
});

function separateInk(pixels: Uint8ClampedArray): Uint8ClampedArray {
	const amounts = new Uint8ClampedArray(pixels.length);
	for (let index = 0; index < pixels.length; index += 4) {
		const brightestChannel = Math.max(pixels[index], pixels[index + 1], pixels[index + 2]);
		const darkestChannel = Math.min(pixels[index], pixels[index + 1], pixels[index + 2]);
		if (darkestChannel >= 225 && brightestChannel - darkestChannel <= 18) continue;
		const gray = 1 - Math.min(brightestChannel, whitePoint) / whitePoint;
		const key = gray * (0.67 + 0.3 * gray);
		const remainingPaper = whitePoint * (1 - key);
		amounts[index] = growInk(1 - pixels[index] / remainingPaper);
		amounts[index + 1] = growInk(1 - pixels[index + 1] / remainingPaper);
		amounts[index + 2] = growInk(1 - pixels[index + 2] / remainingPaper);
		amounts[index + 3] = growInk(key);
	}
	return amounts;
}

function growInk(amount: number): number {
	return 255 * (amount + 0.12 * amount * (1 - amount));
}

function clamp(value: number, maximum: number): number {
	return Math.min(maximum, Math.max(0, value));
}

function inkGrain(x: number, y: number): number {
	const hash = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
	const mixed = Math.imul(hash ^ (hash >>> 13), 1274126177);
	return ((mixed ^ (mixed >>> 16)) & 255) / 255 - 0.5;
}

function hasInk(amounts: Uint8ClampedArray, index: number): boolean {
	return amounts[index] > 0 || amounts[index + 1] > 0 || amounts[index + 2] > 0 || amounts[index + 3] > 0;
}

function printPlate(image: ImageData, amounts: Uint8ClampedArray, channel: number, period: number) {
	const { data, width, height } = image;
	const { cosine, sine, shiftX, shiftY, transmission } = inkPlates[channel];
	for (let y = 0; y < height; y++) {
		const screenRowX = y * sine / period + shiftX;
		const screenRowY = y * cosine / period + shiftY;
		for (let x = 0; x < width; x++) {
			const index = (y * width + x) * 4;
			if (data[index + 3] === 0 || !hasInk(amounts, index)) continue;
			const screenX = x * cosine / period + screenRowX;
			const screenY = -x * sine / period + screenRowY;
			const deltaX = screenX - Math.round(screenX);
			const deltaY = screenY - Math.round(screenY);
			const sampleX = clamp(Math.round(x - period * (deltaX * cosine - deltaY * sine)), width - 1);
			const sampleY = clamp(Math.round(y - period * (deltaX * sine + deltaY * cosine)), height - 1);
			const sample = (sampleY * width + sampleX) * 4;
			const pixelInk = amounts[index + channel];
			const cellInk = data[sample + 3] > 127 ? amounts[sample + channel] : pixelInk;
			const level = Math.round(0.85 * cellInk + 0.15 * pixelInk);
			if (level === 0) continue;
			const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
			const edge = (dotRadii[level] - distance) * period;
			const ink = clamp(0.5 + edge + inkGrain(x, y) * 0.56, 1);
			data[index] *= 1 - (1 - transmission[0]) * ink;
			data[index + 1] *= 1 - (1 - transmission[1]) * ink;
			data[index + 2] *= 1 - (1 - transmission[2]) * ink;
		}
	}
}

export function renderHalftone(image: ImageData, period: number): void {
	const { data } = image;
	const amounts = separateInk(data);
	for (let index = 0; index < data.length; index += 4) {
		data[index] = 255;
		data[index + 1] = 255;
		data[index + 2] = 255;
	}

	inkPlates.forEach((_, channel) => printPlate(image, amounts, channel, period));
}
