import {jsxDEV as base,Fragment} from 'react/jsx-dev-runtime';
import {localProps} from './locale.mjs';
export {Fragment};
export const jsxDEV=(type,props,...args)=>base(type,localProps(type,props),...args);
