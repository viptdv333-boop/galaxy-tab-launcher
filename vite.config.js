import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Scale absolute text only once. Inherited and em sizes already follow the parent.
// Keep keyboard keys, app artwork and the zoom of each native window unchanged.
const shellText={
  postcssPlugin:'shell-text',
  Once(root){
    if(/[/\\]keyboard\.css$/i.test(root.source?.input.file||''))return;
    root.walkDecls(/^font-(size|weight)$/,decl=>{
      const v=decl.value;
      if(decl.prop==='font-size'&&/^(?:[\d.]+px|clamp\(.+\))$/.test(v)){
        decl.value='calc('+v+' * var(--typeScale,1))';
      }else if(decl.prop==='font-weight'&&/^\d+$/.test(v)&&Number(v)<700){
        decl.value='max('+v+',var(--typeWeight,0))';
      }
    });
  }
};

export default defineConfig({
  css:{postcss:{plugins:[shellText]}},
  plugins: [react({jsxImportSource:'@galaxy/locale'})],
  esbuild:{jsxImportSource:'@galaxy/locale'},
  resolve:{alias:{
    '@galaxy/locale/jsx-runtime':new URL('./src/locale-jsx-runtime.mjs',import.meta.url).pathname.replace(/^\/(\w:)/,'$1'),
    '@galaxy/locale/jsx-dev-runtime':new URL('./src/locale-jsx-dev-runtime.mjs',import.meta.url).pathname.replace(/^\/(\w:)/,'$1')
  }},
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
});
