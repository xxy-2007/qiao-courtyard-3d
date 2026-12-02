'use strict';
const path = require('node:path');
const fs = require('node:fs');
const esbuild = require('esbuild');

async function build() {
 const entry = path.join(__dirname, 'src', 'three-entry.js');
 const outfile = path.join(__dirname, 'shell', 'three-vendor.js');
 await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020', 'chrome87', 'safari14'],
  outfile,
  legalComments: 'none',
  logLevel: 'silent'
 });
 const size = fs.statSync(outfile).size;
 console.log('Built shell/three-vendor.js (' + (size / 1024).toFixed(1) + ' KB)');
}

build().catch(err => {
 console.error(err);
 process.exitCode = 1;
});
