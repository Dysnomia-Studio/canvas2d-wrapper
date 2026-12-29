import computeEventPositions from './computeEventPositions';

const state = { width: 320, height: 200, left: 16, top: -8, zoom: 2, prevX: null, prevY: null };

test('measures the pointer from the canvas inside a positioned parent', () => {
	const canvas = document.createElement('canvas');
	// The canvas starts at (0, 0) in its parent, which is offset in the viewport.
	canvas.getBoundingClientRect = () => new DOMRect(120, 60, 320, 200);
	const event = new MouseEvent('click', { clientX: 204, clientY: 92 });
	canvas.dispatchEvent(event);

	expect(computeEventPositions(state, event, 16)).toEqual({
		left: 68, top: 40, posOnMap: { x: 2, y: 1 },
	});
});

test('uses the current viewport position after scrolling', () => {
	const canvas = document.createElement('canvas');
	const initial = new DOMRect(120, 60, 320, 200);
	canvas.getBoundingClientRect = () => new DOMRect(80, -20, 320, 200);
	const event = new MouseEvent('contextmenu', { clientX: 164, clientY: 12 });
	Object.defineProperties(event, { pageX: { value: 204 }, pageY: { value: 92 } });
	canvas.dispatchEvent(event);

	expect(computeEventPositions({ ...state, boundingClientRect: initial }, event, 16)).toEqual({
		left: 68, top: 40, posOnMap: { x: 2, y: 1 },
	});
});
