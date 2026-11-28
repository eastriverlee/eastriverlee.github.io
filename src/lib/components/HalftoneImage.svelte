<script lang="ts">
	import { onMount } from 'svelte';
	import { renderHalftone } from '$lib/halftone';

	type Props = {
		sourceURL: string;
		alt: string;
		width: number;
		height: number;
	};

	let { sourceURL, alt, width, height }: Props = $props();
	let source: HTMLImageElement;
	let canvas: HTMLCanvasElement;
	let hasPrint = $state(false);
	const pixelScale = 3;
	const screenPeriod = 1.2;

	function printImage() {
		if (!source.naturalWidth || !source.clientWidth || !source.clientHeight) return;
		const width = source.clientWidth * pixelScale;
		const height = source.clientHeight * pixelScale;
		if (hasPrint && canvas.width === width && canvas.height === height) return;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (!context) return;
		canvas.width = width;
		canvas.height = height;
		context.drawImage(source, 0, 0, width, height);
		const image = context.getImageData(0, 0, width, height);
		renderHalftone(image, screenPeriod * pixelScale);
		context.putImageData(image, 0, 0);
		hasPrint = true;
	}

	function printLoadedImage() {
		hasPrint = false;
		printImage();
	}

	onMount(() => {
		const observer = new ResizeObserver(printImage);
		observer.observe(source);
		return () => observer.disconnect();
	});
</script>

<span class="artwork">
	<img
		bind:this={source}
		class:has-print={hasPrint}
		src={sourceURL}
		{alt}
		{width}
		{height}
		loading="lazy"
		decoding="async"
		onload={printLoadedImage}
	/>
	<canvas bind:this={canvas} class:has-print={hasPrint} aria-hidden="true"></canvas>
</span>

<style>
	.artwork {
		position: relative;
		display: block;
	}

	img {
		display: block;
		width: 100%;
		height: auto;
	}

	img.has-print {
		opacity: 0;
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		visibility: hidden;
		pointer-events: none;
	}

	canvas.has-print {
		visibility: visible;
	}
</style>
