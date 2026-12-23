/**
 * How the 3D views look, shared by every designer and remembered on this device:
 *  - sketch: clean SketchUp-style drawing (light colours, black outlines, soft shadows)
 *  - lightsOn: evening view, the room's ceiling and wall lights switched on
 *  - dark: studio look, the room on a dark floor grid (default); off: the old light background
 */
import { createSlice } from '@reduxjs/toolkit';

export interface ViewState {
  sketch: boolean;
  lightsOn: boolean;
  dark: boolean;
}

const KEY = 'cubik.view';
function load(): ViewState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ViewState>;
    return { sketch: !!v.sketch, lightsOn: !!v.lightsOn, dark: v.dark ?? true };
  } catch {
    return { sketch: false, lightsOn: false, dark: true };
  }
}
function save(s: ViewState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

const slice = createSlice({
  name: 'view',
  initialState: load(),
  reducers: {
    toggleSketch(s) {
      s.sketch = !s.sketch;
      save(s);
    },
    setDark(s, a: { payload: boolean }) {
      s.dark = a.payload;
      save(s);
    },
    setLightsOn(s, a: { payload: boolean }) {
      s.lightsOn = a.payload;
      save(s);
    },
  },
});

export const viewActions = slice.actions;
export default slice.reducer;
