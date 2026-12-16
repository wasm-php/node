<?php
declare(strict_types=1);
require getenv('NODE_TEST_AUTOLOAD')?:__DIR__.'/../vendor/autoload.php';
$dir=sys_get_temp_dir().'/wasm-node-'.bin2hex(random_bytes(6));
if(!mkdir($dir,0700)){
	throw new RuntimeException('Cannot create test directory');
}
try{
	file_put_contents($dir.'/data.json','{"answer":42}');
	file_put_contents($dir.'/math.js',"exports.add=function(a,b){return a+b;};\nmodule.exports.double=function(value){return value*2;};\n");
	file_put_contents($dir.'/lib.js',"exports.value=21;\n");
	file_put_contents($dir.'/esm.json','{"value":5}');
	file_put_contents($dir.'/cjs.cjs',"exports.fromCjs=7;\nexports.answer=3;\n");
	file_put_contents($dir.'/math.mjs',"export const answer=42;\nexport default function double(value){return value*2;}\n");
	file_put_contents($dir.'/app.mjs',<<<'JS'
import double,{answer} from './math.mjs';
import data from './esm.json';
import cjs,{fromCjs} from './cjs.cjs';
import * as fs from 'fs';
import path from 'path';
export const total=double(answer)+data.value+fromCjs+cjs.answer;
export const named=fs.existsSync('/etc/hosts');
export const basename=path.basename('/a/b.txt');
export const top=await Promise.resolve(9);
JS);
	file_put_contents($dir.'/dynamic.mjs',"const module=await import('./math.mjs');\nexport default module.answer;\n");
	file_put_contents($dir.'/exit.mjs',"process.exit(7);\nexport default 1;\n");
	$pkg=$dir.'/pkg';
	mkdir($pkg,0700);
	file_put_contents($pkg.'/package.json','{"type":"module"}');
	file_put_contents($pkg.'/dep.js',"export const value=11;\n");
	file_put_contents($pkg.'/entry.js',"import {value} from './dep.js';\nexport default value+1;\n");
	file_put_contents($dir.'/app.js',<<<'JS'
const fs=require('fs');
const path=require('path');
const math=require('./math.js');
const data=require('./data.json');
const lib=require('./lib');
const out=path.join(process.argv[2],'nested','out.txt');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,Buffer.from('sum='+math.add(data.answer,8),'utf8'));
const text=fs.readFileSync(out,'utf8');
const names=fs.readdirSync(process.argv[2]).sort();
const stat=fs.statSync(out);
const blob=fs.readFileSync(out);
module.exports={
	value:math.double(lib.value),
	text:text,
	names:names,
	isFile:stat.isFile(),
	blobHex:blob.toString('hex'),
	exists:fs.existsSync(out),
	missing:fs.existsSync(path.join(process.argv[2],'missing.txt')),
	cwd:typeof process.cwd(),
	env:typeof process.env,
	argv:process.argv.slice(2),
};
JS);
	$node=NodeJS\Node::create(engine:new Wasm\Runtime($argv[1]??null));
	try{
		$result=$node->run($dir.'/app.js',[$dir.'/work']);
		$expected=[
			'value'=>42,
			'text'=>'sum=50',
			'names'=>['nested'],
			'isFile'=>true,
			'blobHex'=>bin2hex('sum=50'),
			'exists'=>true,
			'missing'=>false,
			'cwd'=>'string',
			'env'=>'object',
			'argv'=>[$dir.'/work'],
		];
		if($result!==$expected){
			throw new RuntimeException('Run mismatch: '.var_export($result,true));
		}
		if($node->eval('require("path").basename("/a/b.txt")')!=='b.txt'){
			throw new RuntimeException('Eval path');
		}
		if($node->eval('Buffer.from("hi").toString("hex")')!=='6869'){
			throw new RuntimeException('Eval Buffer');
		}
		if($node->eval('1+2')!==3){
			throw new RuntimeException('Eval arithmetic');
		}
		$checks=[
			'require("util").format("%s:%d","x",7)'=>'x:7',
			'JSON.stringify(require("querystring").parse("a=1&b=2"))'=>'{"a":"1","b":"2"}',
			'require("crypto").createHash("sha256").update("abc").digest("hex")'=>'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
			'new Promise(resolve=>setTimeout(()=>resolve(42),0))'=>42,
			'require("http").createServer() instanceof require("events").EventEmitter'=>true,
			'require("child_process").execSync("echo hi")'=>'',
			'require("zlib").gzipSync(Buffer.from("abc")).toString()'=>'abc',
			'new (require("url").URL)("https://example.com/a?x=1").pathname'=>'/a',
			'require("fs").promises.readFile('.var_export($dir.'/data.json',true).',"utf8").then(JSON.parse).then(x=>x.answer)'=>42,
		];
		foreach($checks as$source=>$expected){
			$actual=$node->eval($source);
			if($actual!==$expected){
				throw new RuntimeException('Eval mismatch: '.var_export($actual,true));
			}
		}
		$esm=$node->run($dir.'/app.mjs');
		if(($esm['total']??null)!==99||($esm['named']??null)!==true||($esm['basename']??null)!=='b.txt'||($esm['top']??null)!==9){
			throw new RuntimeException('ESM mismatch: '.var_export($esm,true));
		}
		if($node->run($dir.'/dynamic.mjs')!==['default'=>42]){
			throw new RuntimeException('Dynamic import');
		}
		if($node->run($pkg.'/entry.js')!==['default'=>12]){
			throw new RuntimeException('Package module');
		}
		if($node->run($dir.'/exit.mjs')!==null||$node->exit_code()!==7){
			throw new RuntimeException('Module exit');
		}
		if($node->eval('process.exit(7)')!==null||$node->exit_code()!==7){
			throw new RuntimeException('Process exit');
		}
		echo"NodeJS smoke passed\n";
	}finally{
		$node->close();
	}
}finally{
	$it=new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST);
	foreach($it as$entry){
		if($entry->isDir()){
			rmdir($entry->getPathname());
		}else{
			unlink($entry->getPathname());
		}
	}
	rmdir($dir);
}
