import {jsx as base,jsxs as bases,Fragment} from 'react/jsx-runtime';
import {localProps} from './locale.mjs';
export {Fragment};
export const jsx=(type,props,key)=>base(type,localProps(type,props),key);
export const jsxs=(type,props,key)=>bases(type,localProps(type,props),key);
