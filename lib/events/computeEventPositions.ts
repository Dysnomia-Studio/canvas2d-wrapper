import Canvas2DState from "../types/Canvas2DState";

export default function computeEventPositions(props: Canvas2DState, event: MouseEvent, tileSize: number) {
	const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
	const left = event.clientX - rect.left - props.left;
	const top = event.clientY - rect.top - props.top;
	const posOnMap = { x: Math.floor(left / tileSize / props.zoom), y: Math.floor(top / tileSize / props.zoom) };

	return { left, top, posOnMap };
}
