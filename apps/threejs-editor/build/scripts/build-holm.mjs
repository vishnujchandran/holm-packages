import fs from 'node:fs';
import path from 'node:path';

const root = new URL( '..', import.meta.url ).pathname;
const out = path.join( root, 'holm' );
const web = path.join( out, 'web' );

function copy( src, dest ) {

	const stat = fs.statSync( src );

	if ( stat.isDirectory() ) {

		fs.mkdirSync( dest, { recursive: true } );

		for ( const entry of fs.readdirSync( src ) ) {

			copy( path.join( src, entry ), path.join( dest, entry ) );

		}

	} else {

		fs.mkdirSync( path.dirname( dest ), { recursive: true } );
		fs.copyFileSync( src, dest );

	}

}

fs.rmSync( out, { recursive: true, force: true } );
fs.mkdirSync( web, { recursive: true } );

copy( path.join( root, 'editor' ), web );
copy( path.join( root, 'build' ), path.join( web, 'build' ) );
copy( path.join( root, 'examples', 'jsm' ), path.join( web, 'examples', 'jsm' ) );
copy( path.join( root, 'examples', 'fonts' ), path.join( web, 'examples', 'fonts' ) );
copy( path.join( root, 'examples', 'files' ), path.join( web, 'files' ) );
copy( path.join( root, 'files', 'favicon.ico' ), path.join( web, 'files', 'favicon.ico' ) );
copy( path.join( root, 'files', 'favicon_white.ico' ), path.join( web, 'files', 'favicon_white.ico' ) );
copy( path.join( root, 'LICENSE' ), path.join( out, 'LICENSE.threejs' ) );
copy( path.join( root, 'holm-src', 'holm.json' ), path.join( out, 'holm.json' ) );
copy( path.join( root, 'holm-src', 'main.js' ), path.join( out, 'api', 'main.js' ) );
copy( path.join( root, 'holm-src', 'README.md' ), path.join( out, 'README.md' ) );

fs.writeFileSync( path.join( web, 'js', 'holm-config.js' ), 'window.__THREE_EDITOR_HOLM__ = true;\n' );

const indexPath = path.join( web, 'index.html' );
let index = fs.readFileSync( indexPath, 'utf8' );
index = index.replace( '<link rel="stylesheet" href="css/main.css">', '<link rel="stylesheet" href="css/main.css">\n\t\t<script src="js/holm-config.js"></script>' );
index = index.replaceAll( '"../build/', '"./build/' );
index = index.replaceAll( '"../examples/jsm/', '"./examples/jsm/' );
index = index.replaceAll( '"../examples/', '"./examples/' );
index = index.replaceAll( '"../files/', '"./files/' );
index = index.replaceAll( "'../examples/jsm/", "'./examples/jsm/" );
fs.writeFileSync( indexPath, index );

console.log( `Built ${ out }` );
