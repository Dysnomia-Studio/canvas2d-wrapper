import React, { useCallback, useEffect } from 'react';
import elementClick from './events/elementClick';
import elementRightClick from './events/elementRightClick';
import mouseMove from './events/mouseMove';
import mouseWheel from './events/mouseWheel';
import calcRatioForMinimap from './functions/calcRatioForMinimap';
import calcTileSize from './functions/calcTileSize.ts';
import sortElements from './functions/sortElements';
import useCanvasState from './hooks/useCanvasState.ts';
import useCanvasStateSetter from './hooks/useCanvasStateSetter.ts';
import './index.css';
import { Position2D, Text } from './main.ts';
import renderCanvas from './render/renderCanvas';
import renderText from './render/renderText.ts';
import CanvasObject from './shapes/CanvasObject.ts';
import { Canvas2DProps } from './types/Canvas2DProps';

const elements: { [id: string]: CanvasObject[] } = {};
const initialClickMousePosition: { [id: string]: Position2D } = {};
const frames: { [id: string]: number[] } = {};
const frameRate: { [id: string]: number } = {};
const HASMOVED_MIN_MOVEMENT = 5; // px

export default function Canvas2D({
	width,
	height,
	trackMouseMove = true,
	minZoom = 1,
	maxZoom = 1,
	tileSize = 1,
	onClick,
	onRightClick,
	onHover,
	onElementMoved,
	onWheel,
	onFrame,
	lockXAxis = false,
	lockYAxis = false,
	smoothingQuality = 'medium',
	dragObjects = false,
	showMinimap = false,
	minimapWidth = 240,
	minimapHeight = 120,
	minimapDisplayFilter = (_e) => true,
	minimapAutomaticZoomFilter = (_e) => true,
	showFrameRate = false,
	...otherProps
}: Readonly<Canvas2DProps>) {
	if (!elements[otherProps.id]) {
		elements[otherProps.id] = [];
	}

	// Hooks
	const state = useCanvasState(otherProps.id);
	const setState = useCanvasStateSetter(otherProps.id);

	useEffect(() => {
		if (!showFrameRate) {
			return;
		}

		frames[otherProps.id] = frames[otherProps.id] ?? [];

		const cleanIntervalId = setInterval(() => {
			frames[otherProps.id] = frames[otherProps.id].filter((x) => x >= performance.now() - (3_600 * 10));
		}, 10000);

		const refreshIntervalId = setInterval(() => {
			frameRate[otherProps.id] = frames[otherProps.id].filter((x) => x > performance.now() - 1000).length
		}, 250);

		return () => {
			clearInterval(refreshIntervalId);
			clearInterval(cleanIntervalId);
		}
	}, [showFrameRate]);

	const canvasRef = useCallback((canvas: HTMLCanvasElement) => {
		if (canvas !== null) {
			const context = canvas.getContext('2d');
			if (!context) {
				return;
			}

			if (smoothingQuality) {
				context.imageSmoothingEnabled = true;
				context.imageSmoothingQuality = smoothingQuality;
			} else {
				context.imageSmoothingEnabled = false;
			}

			setState((s) => ({
				...s,
				boundingClientRect: canvas.getBoundingClientRect(),
				canvas,
				context,
				left: width / 2,
				top: height / 2,
				width,
				height,
				zoom: 1,
			}));
		}
	}, []);

	const canvasMapRef = useCallback((minimapCanvas: HTMLCanvasElement) => {
		if (minimapCanvas !== null) {
			const minimapContext = minimapCanvas.getContext('2d');
			if (!minimapContext) {
				return;
			}

			setState((s) => ({
				...s,
				minimapBoundingClientRect: minimapCanvas.getBoundingClientRect(),
				minimapCanvas,
				minimapContext,
			}));
		}
	}, []);

	const onWheelFn = useCallback((e: React.WheelEvent) => {
		if (onWheel) {
			onWheel(e.nativeEvent);
		}

		if (minZoom !== maxZoom) {
			mouseWheel(e, setState, minZoom, maxZoom, tileSize);
		}
	}, [onWheel, maxZoom, minZoom]);

	// Check inputs
	if (minZoom > maxZoom) {
		throw new Error('minZoom should be lower than maxZoom.');
	}

	// Render
	let onMouseMove: undefined | ((e: React.PointerEvent) => void);
	if (trackMouseMove) {
		onMouseMove = (e: React.PointerEvent) => mouseMove(e, elements[otherProps.id], tileSize, state, setState, lockXAxis, lockYAxis, dragObjects, onElementMoved, onHover);
	}

	let onClickFn;
	if (onClick) {
		onClickFn = (e: React.MouseEvent) => {
			let hasMoved = false;
			if (initialClickMousePosition[otherProps.id]) {
				hasMoved = Math.abs(initialClickMousePosition[otherProps.id].x - e.nativeEvent.screenX) > HASMOVED_MIN_MOVEMENT || Math.abs(initialClickMousePosition[otherProps.id].y - e.nativeEvent.screenY) > HASMOVED_MIN_MOVEMENT;
			}
			onClick(elementClick(e, elements[otherProps.id], tileSize, state, hasMoved));
		};
	}

	// Click: monitore movement
	useEffect(() => {
		if (onClick && state.canvas) {
			function clickMonitoring(e: MouseEvent) {
				initialClickMousePosition[otherProps.id] = { x: e.screenX, y: e.screenY };
			}

			state.canvas.addEventListener('mousedown', clickMonitoring);
			return () => { state.canvas?.removeEventListener('mousedown', clickMonitoring); };
		}
	}, [state.canvas, onClick, otherProps.id]);


	// Right click Event
	useEffect(() => {
		function onRightClickEvent(e: MouseEvent) {
			e.preventDefault();
			if (onRightClick) {
				onRightClick(elementRightClick(e, elements[otherProps.id], tileSize, state));
			}
		}

		if (onRightClick && state.canvas) {
			state.canvas.addEventListener('contextmenu', onRightClickEvent);
			return () => { state.canvas?.removeEventListener('contextmenu', onRightClickEvent); };
		}
	}, [state.canvas, onRightClick]);

	// Canvas render loop
	useEffect(() => {
		let shouldRender = true;
		function render() {
			if (!shouldRender) {
				return;
			}

			
			const now = performance.now();
			frames[otherProps.id]?.push(now);
			elements[otherProps.id] = [...onFrame()];

			const sortedElements = sortElements(elements[otherProps.id]);

			if (state.context) {
				renderCanvas(
					state.context,
					width,
					height,
					sortedElements,
					tileSize,
					state,
				);

				if (showFrameRate && frameRate[otherProps.id]) {
					state.context.fillStyle = 'black';
					state.context.strokeStyle = 'white';

					renderText(
						state.context,
						new Text({
							id: '__framerate',
							fill: 'black',
							stroke: 'white',
							font: '50px sans-serif',
							hasCollisions: false,
							text: frameRate[otherProps.id].toString(),
							x: ((width / 2) - 90) / state.zoom,
							y: ((-1 * height / 2) + 45) / state.zoom,
							zIndex: 10000
						}),
						width / 2,
						height / 2,
						calcTileSize(tileSize, state.zoom)
					)

					elements[otherProps.id].push();
				}
			}

			if (showMinimap && state.minimapContext) {
				const filteredElementsList = sortedElements.filter(minimapDisplayFilter);
				const ratio = calcRatioForMinimap(filteredElementsList.filter(minimapAutomaticZoomFilter), width, height, minimapWidth, minimapHeight, tileSize);

				renderCanvas(
					state.minimapContext,
					minimapWidth,
					minimapHeight,
					filteredElementsList,
					tileSize / ratio,
					{ left: minimapWidth / 2, top: minimapHeight / 2, zoom: 1, width: minimapWidth, height: minimapHeight, prevX: null, prevY: null },
				);
			}




			globalThis.requestAnimationFrame(render);
		}
		globalThis.requestAnimationFrame(render);

		return () => { shouldRender = false; };
	}, [state.left, state.top, state.zoom, state.context, onFrame, showFrameRate]);

	// On width/height change: reset view and setState
	useEffect(() => {
		setState((s) => ({
			...s,
			left: width / 2,
			top: height / 2,
			width,
			height,
		}));
	}, [width, height]);

	return (
		<>
			<canvas
				ref={canvasRef}
				width={width}
				height={height}
				onPointerMove={onMouseMove}
				onWheel={onWheelFn}
				onClick={onClickFn}
				className="canvas2d-wrapper"
				{...otherProps}
			/>

			{
				showMinimap && <canvas
					ref={canvasMapRef}
					width={minimapWidth}
					height={minimapHeight}
					className="canvas2d-wrapper-minimap"
				/>}
		</>
	);
}
