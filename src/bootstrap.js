(function(){
	const config=globalThis.__wasmNodeConfig||{};
	const b64chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
	function bytesToBase64(bytes){
		let out='';
		for(let i=0;i<bytes.length;i+=3){
			const b0=bytes[i];
			const b1=i+1<bytes.length?bytes[i+1]:0;
			const b2=i+2<bytes.length?bytes[i+2]:0;
			out+=b64chars[b0>>2];
			out+=b64chars[((b0&3)<<4)|(b1>>4)];
			out+=i+1<bytes.length?b64chars[((b1&15)<<2)|(b2>>6)]:'=';
			out+=i+2<bytes.length?b64chars[b2&63]:'=';
		}
		return out;
	}
	function base64ToBytes(value){
		let s=String(value).replace(/-/g,'+').replace(/_/g,'/').replace(/[^A-Za-z0-9+/=]/g,'');
		while(s.length%4!==0){
			s+='=';
		}
		const out=[];
		for(let i=0;i<s.length;i+=4){
			const a=b64chars.indexOf(s.charAt(i));
			const b=b64chars.indexOf(s.charAt(i+1));
			const c=s.charAt(i+2)==='='?-1:b64chars.indexOf(s.charAt(i+2));
			const d=s.charAt(i+3)==='='?-1:b64chars.indexOf(s.charAt(i+3));
			if(a<0||b<0){
				throw new Error('Invalid base64 string');
			}
			out.push((a<<2)|(b>>4));
			if(c>=0){
				out.push(((b&15)<<4)|(c>>2));
			}
			if(c>=0&&d>=0){
				out.push(((c&3)<<6)|d);
			}
		}
		return out;
	}
	function bytesToHex(bytes){
		let out='';
		for(let i=0;i<bytes.length;i++){
			const h=bytes[i].toString(16);
			out+=h.length===1?'0'+h:h;
		}
		return out;
	}
	function normalizeEncoding(encoding){
		return String(encoding||'utf8').toLowerCase().replace(/_/g,'-');
	}
	function utf8Encode(str){
		const out=[];
		for(let i=0;i<str.length;i++){
			let code=str.charCodeAt(i);
			if(code>=0xD800&&code<=0xDBFF&&i+1<str.length){
				const next=str.charCodeAt(i+1);
				if(next>=0xDC00&&next<=0xDFFF){
					code=0x10000+((code-0xD800)<<10)+(next-0xDC00);
					i++;
				}
			}
			if(code<0x80){
				out.push(code);
			}else if(code<0x800){
				out.push(0xC0|(code>>6),0x80|(code&63));
			}else if(code<0x10000){
				out.push(0xE0|(code>>12),0x80|((code>>6)&63),0x80|(code&63));
			}else{
				out.push(0xF0|(code>>18),0x80|((code>>12)&63),0x80|((code>>6)&63),0x80|(code&63));
			}
		}
		return out;
	}
	function utf8Decode(bytes){
		let out='';
		for(let i=0;i<bytes.length;){
			const b0=bytes[i++];
			if(b0<0x80){
				out+=String.fromCharCode(b0);
			}else if(b0>=0xC0&&b0<0xE0&&i<bytes.length){
				const b1=bytes[i++];
				out+=String.fromCharCode(((b0&31)<<6)|(b1&63));
			}else if(b0>=0xE0&&b0<0xF0&&i+1<bytes.length){
				const b1=bytes[i++];
				const b2=bytes[i++];
				out+=String.fromCharCode(((b0&15)<<12)|((b1&63)<<6)|(b2&63));
			}else if(b0>=0xF0&&b0<0xF8&&i+2<bytes.length){
				const b1=bytes[i++];
				const b2=bytes[i++];
				const b3=bytes[i++];
				const cp=((b0&7)<<18)|((b1&63)<<12)|((b2&63)<<6)|(b3&63);
				const u=cp-0x10000;
				out+=String.fromCharCode(0xD800+(u>>10),0xDC00+(u&1023));
			}else{
				out+='\uFFFD';
			}
		}
		return out;
	}
	function stringToBytes(value,encoding){
		const enc=normalizeEncoding(encoding);
		if(enc==='utf8'||enc==='utf-8'){
			return utf8Encode(value);
		}
		if(enc==='ascii'||enc==='latin1'||enc==='binary'){
			const out=[];
			for(let i=0;i<value.length;i++){
				out.push(value.charCodeAt(i)&255);
			}
			return out;
		}
		if(enc==='hex'){
			if(value.length%2!==0){
				throw new Error('Invalid hex string');
			}
			const out=[];
			for(let i=0;i<value.length;i+=2){
				const byte=parseInt(value.substr(i,2),16);
				if(isNaN(byte)){
					throw new Error('Invalid hex string');
				}
				out.push(byte);
			}
			return out;
		}
		if(enc==='base64'||enc==='base64url'){
			return base64ToBytes(value);
		}
		throw new Error('Unsupported encoding: '+encoding);
	}
	class Buffer{
		constructor(bytes){
			this._bytes=bytes;
			this.length=bytes.length;
			for(let i=0;i<bytes.length;i++){
				this[i]=bytes[i];
			}
		}
		static from(value,encoding){
			if(value instanceof Buffer){
				return new Buffer(value._bytes.slice());
			}
			if(typeof value==='string'){
				return new Buffer(stringToBytes(value,encoding||'utf8'));
			}
			if(value&&typeof value.length==='number'){
				const out=[];
				for(let i=0;i<value.length;i++){
					out.push(Number(value[i])&255);
				}
				return new Buffer(out);
			}
			throw new TypeError('Unsupported Buffer input');
		}
		static alloc(size,fill){
			const n=Number(size)|0;
			if(n<0){
				throw new RangeError('Invalid buffer size');
			}
			const out=new Array(n);
			if(fill===undefined){
				for(let i=0;i<n;i++){
					out[i]=0;
				}
			}else if(typeof fill==='number'){
				for(let i=0;i<n;i++){
					out[i]=fill&255;
				}
			}else if(typeof fill==='string'){
				const bytes=stringToBytes(fill,'utf8');
				for(let i=0;i<n;i++){
					out[i]=bytes.length?bytes[i%bytes.length]:0;
				}
			}else if(fill instanceof Buffer){
				for(let i=0;i<n;i++){
					out[i]=fill.length?fill._bytes[i%fill.length]:0;
				}
			}else{
				for(let i=0;i<n;i++){
					out[i]=0;
				}
			}
			return new Buffer(out);
		}
		static concat(values,totalLength){
			const buffers=[];
			let total=0;
			for(let i=0;i<values.length;i++){
				const buffer=values[i] instanceof Buffer?values[i]:Buffer.from(values[i]);
				buffers.push(buffer._bytes);
				total+=buffer.length;
			}
			if(totalLength!==undefined){
				total=Math.max(0,Math.min(total,Number(totalLength)|0));
			}
			const out=new Array(total);
			let offset=0;
			for(let i=0;i<buffers.length&&offset<total;i++){
				const bytes=buffers[i];
				for(let j=0;j<bytes.length&&offset<total;j++){
					out[offset++]=bytes[j];
				}
			}
			while(offset<total){
				out[offset++]=0;
			}
			return new Buffer(out);
		}
		static isBuffer(value){
			return value instanceof Buffer;
		}
		static byteLength(value,encoding){
			if(typeof value==='string'){
				return stringToBytes(value,encoding||'utf8').length;
			}
			return value&&typeof value.length==='number'?value.length:0;
		}
		toString(encoding,start,end){
			if(encoding&&typeof encoding==='object'){
				encoding=encoding.encoding;
			}
			const enc=normalizeEncoding(encoding||'utf8');
			let from=start===undefined?0:Number(start);
			let to=end===undefined?this.length:Number(end);
			if(from<0){
				from=0;
			}
			if(to>this.length){
				to=this.length;
			}
			if(to<from){
				to=from;
			}
			const bytes=this._bytes.slice(from,to);
			if(enc==='utf8'||enc==='utf-8'){
				return utf8Decode(bytes);
			}
			if(enc==='hex'){
				return bytesToHex(bytes);
			}
			if(enc==='base64'||enc==='base64url'){
				let out=bytesToBase64(bytes);
				if(enc==='base64url'){
					out=out.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
				}
				return out;
			}
			if(enc==='ascii'||enc==='latin1'||enc==='binary'){
				let out='';
				for(let i=0;i<bytes.length;i++){
					out+=String.fromCharCode(bytes[i]);
				}
				return out;
			}
			throw new Error('Unsupported encoding: '+encoding);
		}
		toJSON(){
			return {type:'Buffer',data:Array.from(this._bytes)};
		}
	}
	function normalizePath(value){
		if(typeof value!=='string'){
			throw new TypeError('Path must be a string');
		}
		if(value===''){
			return '.';
		}
		const absolute=value.charAt(0)==='/';
		const parts=[];
		const segments=value.split('/');
		for(let i=0;i<segments.length;i++){
			const part=segments[i];
			if(part===''||part==='.'){
				continue;
			}
			if(part==='..'){
				if(parts.length>0&&parts[parts.length-1]!=='..'){
					parts.pop();
				}else if(!absolute){
					parts.push('..');
				}
			}else{
				parts.push(part);
			}
		}
		let out=parts.join('/');
		if(absolute){
			out='/'+out;
		}
		return out===''?(absolute?'/':'.'):out;
	}
	const path={
		sep:'/',
		delimiter:':',
		normalize:normalizePath,
		join:function(){
			const parts=[];
			for(let i=0;i<arguments.length;i++){
				const part=arguments[i];
				if(typeof part==='string'&&part!==''){
					parts.push(part);
				}
			}
			return normalizePath(parts.join('/')||'.');
		},
		resolve:function(){
			let resolved='';
			let absolute=false;
			for(let i=arguments.length-1;i>=-1&&!absolute;i--){
				const part=i>=0?arguments[i]:process.cwd();
				if(typeof part!=='string'||part===''){
					continue;
				}
				if(part.charAt(0)==='/'){
					resolved=part+(resolved?'/'+resolved:'');
					absolute=true;
				}else{
					resolved=part+(resolved?'/'+resolved:'');
				}
			}
			return normalizePath(resolved||'.');
		},
		dirname:function(value){
			let s=String(value);
			let end=s.length;
			while(end>1&&s.charAt(end-1)==='/'){
				end--;
			}
			s=s.slice(0,end);
			const index=s.lastIndexOf('/');
			if(index===-1){
				return '.';
			}
			if(index===0){
				return '/';
			}
			return s.slice(0,index);
		},
		basename:function(value,suffix){
			let s=String(value);
			let end=s.length;
			while(end>1&&s.charAt(end-1)==='/'){
				end--;
			}
			s=s.slice(0,end);
			const index=s.lastIndexOf('/');
			let base=index===-1?s:s.slice(index+1);
			if(typeof suffix==='string'&&suffix!==''&&base.slice(-suffix.length)===suffix){
				base=base.slice(0,-suffix.length);
			}
			return base;
		},
		extname:function(value){
			const base=path.basename(value);
			const index=base.lastIndexOf('.');
			if(index<=0){
				return '';
			}
			return base.slice(index);
		},
		isAbsolute:function(value){
			return String(value).charAt(0)==='/';
		},
	};
	path.posix=path;
	path.parse=function(value){
		const root=path.isAbsolute(value)?'/':'';
		const base=path.basename(value);
		const ext=path.extname(value);
		const name=ext?base.slice(0,-ext.length):base;
		return{root:root,dir:path.dirname(value),base:base,ext:ext,name:name};
	};
	path.format=function(value){
		const dir=value.dir||value.root;
		const base=value.base||((value.name||'')+(value.ext||''));
		return dir?path.join(dir,base):base;
	};
	path.relative=function(from,to){
		const fromParts=path.resolve(from).split('/').filter(Boolean);
		const toParts=path.resolve(to).split('/').filter(Boolean);
		let common=0;
		while(common<fromParts.length&&common<toParts.length&&fromParts[common]===toParts[common]){
			common++;
		}
		const parts=[];
		for(let i=common;i<fromParts.length;i++){
			parts.push('..');
		}
		for(let i=common;i<toParts.length;i++){
			parts.push(toParts[i]);
		}
		return parts.join('/')||'';
	};
	const process={
		argv:[],
		argv0:config.execPath||'wasm-node',
		execPath:config.execPath||'wasm-node',
		env:config.env||{},
		platform:config.platform||'linux',
		arch:config.arch||'x64',
		pid:config.pid||0,
		ppid:0,
		title:'wasm-node',
		version:config.version||'v0.1.0',
		versions:config.versions||{},
		exitCode:undefined,
		cwd:function(){
			return __wasmNodeCwd();
		},
		chdir:function(directory){
			__wasmNodeChdir(String(directory));
		},
		exit:function(code){
			let status=0;
			if(typeof code==='number'){
				status=code|0;
			}else if(code===true){
				status=1;
			}
			__wasmNodeSetExitCode(status);
			throw new Error('__wasmNodeExit');
		},
		nextTick:function(fn){
			const args=Array.prototype.slice.call(arguments,1);
			Promise.resolve().then(function(){
				fn.apply(null,args);
			});
		},
	};
	function makeWriteStream(name){
		return{
			isTTY:false,
			columns:80,
			write:function(chunk,encoding,callback){
				if(typeof encoding==='function'){
					callback=encoding;
					encoding='utf8';
				}
				let text;
				if(Buffer.isBuffer(chunk)){
					text=chunk.toString(typeof encoding==='string'?encoding:'utf8');
				}else{
					text=String(chunk);
				}
				__wasmNodeWrite(name,text);
				if(typeof callback==='function'){
					process.nextTick(callback);
				}
				return true;
			},
			end:function(callback){
				if(typeof callback==='function'){
					process.nextTick(callback);
				}
			},
		};
	}
	process.stdout=makeWriteStream('stdout');
	process.stderr=makeWriteStream('stderr');
	process.stdin={
		isTTY:false,
		on:function(){
			return this;
		},
		once:function(){
			return this;
		},
		resume:function(){
			return this;
		},
		pause:function(){
			return this;
		},
		setEncoding:function(){
			return this;
		},
	};
	function formatValue(value){
		if(typeof value==='string'){
			return value;
		}
		if(value===undefined){
			return 'undefined';
		}
		if(value===null){
			return 'null';
		}
		if(typeof value==='bigint'){
			return String(value)+'n';
		}
		if(value instanceof Error){
			return value.stack||(value.name+': '+value.message);
		}
		if(value instanceof Buffer){
			return '<Buffer '+bytesToHex(value._bytes)+'>';
		}
		try{
			const json=JSON.stringify(value);
			return json===undefined?String(value):json;
		}catch(e){
			return String(value);
		}
	}
	function formatArgs(values){
		const args=Array.prototype.slice.call(values);
		if(typeof args[0]==='string'&&args.length>1){
			let index=1;
			const first=args[0].replace(/%[sdjifoO%]/g,function(token){
				if(token==='%%'){
					return '%';
				}
				if(index>=args.length){
					return token;
				}
				const value=args[index++];
				if(token==='%s'){
					return String(value);
				}
				if(token==='%d'||token==='%i'){
					return String(parseInt(value,10));
				}
				if(token==='%f'){
					return String(parseFloat(value));
				}
				if(token==='%j'){
					try{
						return JSON.stringify(value);
					}catch(e){
						return '[Circular]';
					}
				}
				return formatValue(value);
			});
			return [first].concat(args.slice(index).map(formatValue)).join(' ');
		}
		return args.map(formatValue).join(' ');
	}
	const console={
		log:function(){
			__wasmNodeWrite('stdout',formatArgs(arguments)+'\n');
		},
		info:function(){
			__wasmNodeWrite('stdout',formatArgs(arguments)+'\n');
		},
		debug:function(){
			__wasmNodeWrite('stdout',formatArgs(arguments)+'\n');
		},
		warn:function(){
			__wasmNodeWrite('stderr',formatArgs(arguments)+'\n');
		},
		error:function(){
			__wasmNodeWrite('stderr',formatArgs(arguments)+'\n');
		},
	};
	function optionEncoding(options){
		if(typeof options==='string'){
			return options;
		}
		if(options&&typeof options==='object'&&options.encoding!==undefined){
			return options.encoding;
		}
		return null;
	}
	const fs={
		readFileSync:function(filename,options){
			const encoding=optionEncoding(options);
			const buffer=Buffer.from(__wasmNodeReadFileBase64(String(filename)),'base64');
			return encoding?buffer.toString(encoding):buffer;
		},
		writeFileSync:function(filename,data,options){
			const encoding=optionEncoding(options)||'utf8';
			const buffer=Buffer.isBuffer(data)?data:Buffer.from(typeof data==='string'?data:data,typeof data==='string'?encoding:'utf8');
			__wasmNodeWriteFileBase64(String(filename),buffer.toString('base64'));
			return undefined;
		},
		existsSync:function(filename){
			try{
				return Boolean(__wasmNodeExists(String(filename)));
			}catch(e){
				return false;
			}
		},
		mkdirSync:function(filename,options){
			const recursive=Boolean(options&&typeof options==='object'&&options.recursive);
			__wasmNodeMkdir(String(filename),recursive);
			return undefined;
		},
		readdirSync:function(filename){
			return __wasmNodeReaddir(String(filename));
		},
		unlinkSync:function(filename){
			__wasmNodeUnlink(String(filename));
			return undefined;
		},
		renameSync:function(from,to){
			__wasmNodeRename(String(from),String(to));
			return undefined;
		},
		copyFileSync:function(from,to){
			__wasmNodeCopyFile(String(from),String(to));
			return undefined;
		},
		appendFileSync:function(filename,data,options){
			const encoding=optionEncoding(options)||'utf8';
			const buffer=Buffer.isBuffer(data)?data:Buffer.from(String(data),encoding);
			__wasmNodeAppendFileBase64(String(filename),buffer.toString('base64'));
			return undefined;
		},
		statSync:function(filename){
			const stat=__wasmNodeStat(String(filename));
			if(stat===null||stat===undefined){
				throw new Error("ENOENT: no such file or directory, stat '"+filename+"'");
			}
			return{
				isFile:function(){
					return Boolean(stat.isFile);
				},
				isDirectory:function(){
					return Boolean(stat.isDirectory);
				},
				isSymbolicLink:function(){
					return false;
				},
				size:stat.size,
				mtimeMs:stat.mtimeMs,
			};
		},
	};
	function promiseWrap(fn){
		return function(){
			const args=Array.prototype.slice.call(arguments);
			return Promise.resolve().then(function(){
				return fn.apply(fs,args);
			});
		};
	}
	fs.constants={F_OK:0,R_OK:4,W_OK:2,X_OK:1,COPYFILE_EXCL:1};
	fs.promises={
		readFile:promiseWrap(fs.readFileSync),
		writeFile:promiseWrap(fs.writeFileSync),
		appendFile:promiseWrap(fs.appendFileSync),
		mkdir:promiseWrap(fs.mkdirSync),
		readdir:promiseWrap(fs.readdirSync),
		unlink:promiseWrap(fs.unlinkSync),
		rename:promiseWrap(fs.renameSync),
		copyFile:promiseWrap(fs.copyFileSync),
		stat:promiseWrap(fs.statSync),
	};
	class EventEmitter{
		constructor(){
			this._events=Object.create(null);
			this._maxListeners=10;
		}
		on(event,listener){
			if(typeof listener!=='function'){
				throw new TypeError('Listener must be a function');
			}
			const list=this._events[event]||(this._events[event]=[]);
			list.push(listener);
			return this;
		}
		addListener(event,listener){
			return this.on(event,listener);
		}
		once(event,listener){
			const self=this;
			function wrapped(){
				self.removeListener(event,wrapped);
				return listener.apply(this,arguments);
			}
			wrapped.listener=listener;
			return this.on(event,wrapped);
		}
		prependListener(event,listener){
			if(typeof listener!=='function'){
				throw new TypeError('Listener must be a function');
			}
			const list=this._events[event]||(this._events[event]=[]);
			list.unshift(listener);
			return this;
		}
		prependOnceListener(event,listener){
			const self=this;
			function wrapped(){
				self.removeListener(event,wrapped);
				return listener.apply(this,arguments);
			}
			wrapped.listener=listener;
			return this.prependListener(event,wrapped);
		}
		removeListener(event,listener){
			const list=this._events[event];
			if(!list){
				return this;
			}
			for(let i=list.length-1;i>=0;i--){
				if(list[i]===listener||list[i].listener===listener){
					list.splice(i,1);
				}
			}
			if(!list.length){
				delete this._events[event];
			}
			return this;
		}
		off(event,listener){
			return this.removeListener(event,listener);
		}
		removeAllListeners(event){
			if(event===undefined){
				this._events=Object.create(null);
			}else{
				delete this._events[event];
			}
			return this;
		}
		emit(event){
			const list=this._events[event];
			if(!list||!list.length){
				return false;
			}
			const args=Array.prototype.slice.call(arguments,1);
			const current=list.slice();
			for(let i=0;i<current.length;i++){
				current[i].apply(this,args);
			}
			return true;
		}
		listeners(event){
			return(this._events[event]||[]).slice();
		}
		rawListeners(event){
			return this.listeners(event);
		}
		listenerCount(event){
			return(this._events[event]||[]).length;
		}
		eventNames(){
			return Object.keys(this._events);
		}
		setMaxListeners(count){
			this._maxListeners=count;
			return this;
		}
		getMaxListeners(){
			return this._maxListeners;
		}
		static once(emitter,event){
			return new Promise(function(resolve){
				emitter.once(event,resolve);
			});
		}
	}
	const events={EventEmitter:EventEmitter,once:EventEmitter.once};
	const util={
		format:function(){
			return formatArgs(arguments);
		},
		inspect:function(value){
			return formatValue(value);
		},
		promisify:function(fn){
			return function(){
				const args=Array.prototype.slice.call(arguments);
				return new Promise(function(resolve,reject){
					fn.apply(null,args.concat(function(error){
						const values=Array.prototype.slice.call(arguments,1);
						if(error){
							reject(error);
						}else{
							resolve(values.length<=1?values[0]:values);
						}
					}));
				});
			};
		},
		callbackify:function(fn){
			return function(){
				const args=Array.prototype.slice.call(arguments);
				const callback=args.pop();
				Promise.resolve(fn.apply(null,args)).then(function(value){
					process.nextTick(callback,null,value);
				},function(error){
					process.nextTick(callback,error);
				});
			};
		},
		inherits:function(ctor,superCtor){
			ctor.super_=superCtor;
			ctor.prototype=Object.create(superCtor.prototype,{
				constructor:{value:ctor,enumerable:false,writable:true,configurable:true},
			});
		},
		types:{
			isPromise:function(value){
				return Boolean(value&&typeof value.then==='function');
			},
			isDate:function(value){
				return value instanceof Date;
			},
			isRegExp:function(value){
				return value instanceof RegExp;
			},
			isBuffer:function(value){
				return Buffer.isBuffer(value);
			},
		},
	};
	const os={
		EOL:'\n',
		platform:function(){
			return process.platform;
		},
		arch:function(){
			return process.arch;
		},
		type:function(){
			return process.platform;
		},
		homedir:function(){
			return process.env.HOME||process.env.USERPROFILE||'/tmp';
		},
		tmpdir:function(){
			return process.env.TMPDIR||process.env.TEMP||'/tmp';
		},
		hostname:function(){
			return process.env.HOSTNAME||'localhost';
		},
		release:function(){
			return'';
		},
		version:function(){
			return'';
		},
		cpus:function(){
			return[{model:'wasm-php',speed:0,times:{user:0,nice:0,sys:0,idle:0,irq:0}}];
		},
		totalmem:function(){
			return 0;
		},
		freemem:function(){
			return 0;
		},
		uptime:function(){
			return 0;
		},
		loadavg:function(){
			return[0,0,0];
		},
		networkInterfaces:function(){
			return{};
		},
	};
	const querystring={
		escape:encodeURIComponent,
		unescape:function(value){
			try{
				return decodeURIComponent(value.replace(/\+/g,' '));
			}catch(e){
				return value;
			}
		},
		parse:function(value,separator,equals){
			const result={};
			if(typeof value!=='string'||value===''){
				return result;
			}
			const sep=separator===undefined?'&':String(separator);
			const eq=equals===undefined?'=':String(equals);
			const pairs=value.split(sep);
			for(let i=0;i<pairs.length;i++){
				const part=pairs[i];
				if(part===''){
					continue;
				}
				const index=part.indexOf(eq);
				const key=index===-1?querystring.unescape(part):querystring.unescape(part.slice(0,index));
				const val=index===-1?'':querystring.unescape(part.slice(index+eq.length));
				if(Object.prototype.hasOwnProperty.call(result,key)){
					if(Array.isArray(result[key])){
						result[key].push(val);
					}else{
						result[key]=[result[key],val];
					}
				}else{
					result[key]=val;
				}
			}
			return result;
		},
		stringify:function(value,separator,equals){
			if(!value||typeof value!=='object'){
				return'';
			}
			const sep=separator===undefined?'&':String(separator);
			const eq=equals===undefined?'=':String(equals);
			const parts=[];
			const keys=Object.keys(value);
			for(let i=0;i<keys.length;i++){
				const key=keys[i];
				const item=value[key];
				const values=Array.isArray(item)?item:[item];
				for(let j=0;j<values.length;j++){
					const encodedKey=encodeURIComponent(key);
					const raw=values[j]===undefined?'':String(values[j]);
					parts.push(encodedKey+eq+encodeURIComponent(raw));
				}
			}
			return parts.join(sep);
		},
	};
	function assert(value,message){
		if(!value){
			const error=new Error(message||'Assertion failed');
			error.name='AssertionError';
			error.code='ERR_ASSERTION';
			throw error;
		}
	}
	assert.ok=assert;
	assert.equal=function(actual,expected,message){
		if(actual!=expected){
			assert(false,message||('Expected '+String(expected)+' but got '+String(actual)));
		}
	};
	assert.strictEqual=function(actual,expected,message){
		if(actual!==expected){
			assert(false,message||('Expected '+String(expected)+' but got '+String(actual)));
		}
	};
	assert.notStrictEqual=function(actual,expected,message){
		if(actual===expected){
			assert(false,message||'Expected values to be different');
		}
	};
	assert.deepStrictEqual=function(actual,expected,message){
		if(JSON.stringify(actual)!==JSON.stringify(expected)){
			assert(false,message||'Expected values to be deeply equal');
		}
	};
	assert.throws=function(fn,expected,message){
		let thrown=false;
		try{
			fn();
		}catch(e){
			thrown=true;
		}
		if(!thrown){
			assert(false,message||'Expected function to throw');
		}
	};
	assert.fail=function(message){
		assert(false,message||'Assertion failed');
	};
	const stream=class Stream extends EventEmitter{
		pipe(destination){
			this.on('data',function(chunk){
				if(destination&&typeof destination.write==='function'){
					destination.write(chunk);
				}
			});
			this.on('end',function(){
				if(destination&&typeof destination.end==='function'){
					destination.end();
				}
			});
			return destination;
		}
	};
	class Readable extends stream{
		constructor(){
			super();
			this._chunks=[];
			this._ended=false;
		}
		push(chunk){
			if(chunk===null||chunk===undefined){
				this._ended=true;
				this.emit('end');
				return false;
			}
			const buffer=Buffer.isBuffer(chunk)?chunk:Buffer.from(String(chunk));
			this._chunks.push(buffer);
			this.emit('data',buffer);
			return true;
		}
		read(){
			return this._chunks.length?this._chunks.shift():null;
		}
		resume(){
			return this;
		}
		pause(){
			return this;
		}
		setEncoding(){
			return this;
		}
		destroy(error){
			if(error){
				this.emit('error',error);
			}
			this.emit('close');
			return this;
		}
	}
	class Writable extends stream{
		write(chunk,encoding,callback){
			if(typeof encoding==='function'){
				callback=encoding;
			}
			this.emit('data',chunk);
			if(typeof callback==='function'){
				process.nextTick(callback);
			}
			return true;
		}
		end(chunk,callback){
			if(typeof chunk==='function'){
				callback=chunk;
				chunk=null;
			}
			if(chunk!==undefined&&chunk!==null){
				this.write(chunk);
			}
			this.emit('finish');
			if(typeof callback==='function'){
				process.nextTick(callback);
			}
			return this;
		}
	}
	class Duplex extends Readable{
		write(chunk,encoding,callback){
			return Writable.prototype.write.call(this,chunk,encoding,callback);
		}
		end(){
			return Writable.prototype.end.apply(this,arguments);
		}
	}
	class Transform extends Duplex{
		_transform(chunk,encoding,callback){
			callback(null,chunk);
		}
		write(chunk,encoding,callback){
			if(typeof encoding==='function'){
				callback=encoding;
				encoding='utf8';
			}
			const self=this;
			this._transform(chunk,encoding,function(error,data){
				if(error){
					self.emit('error',error);
					if(typeof callback==='function'){
						callback(error);
					}
					return;
				}
				if(data!==undefined&&data!==null){
					Readable.prototype.push.call(self,data);
				}
				if(typeof callback==='function'){
					callback();
				}
			});
			return true;
		}
	}
	class PassThrough extends Transform{}
	const streamModule={
		Stream:stream,
		Readable:Readable,
		Writable:Writable,
		Duplex:Duplex,
		Transform:Transform,
		PassThrough:PassThrough,
		pipeline:function(){
			const args=Array.prototype.slice.call(arguments);
			const callback=typeof args[args.length-1]==='function'?args.pop():null;
			for(let i=0;i<args.length-1;i++){
				if(args[i]&&typeof args[i].pipe==='function'){
					args[i].pipe(args[i+1]);
				}
			}
			if(callback){
				process.nextTick(callback);
			}
		},
		finished:function(streamValue,callback){
			if(typeof callback==='function'){
				process.nextTick(callback);
			}
		},
	};
	const crypto={
		randomBytes:function(size,callback){
			const buffer=Buffer.from(__wasmNodeRandomBytesBase64(Number(size)|0),'base64');
			if(typeof callback==='function'){
				process.nextTick(function(){
					callback(null,buffer);
				});
				return undefined;
			}
			return buffer;
		},
		createHash:function(algorithm){
			const chunks=[];
			const object={
				update:function(data,encoding){
					chunks.push(Buffer.isBuffer(data)?data:Buffer.from(String(data),encoding||'utf8'));
					return object;
				},
				digest:function(encoding){
					const data=Buffer.concat(chunks);
					const hash=Buffer.from(__wasmNodeHashBase64(String(algorithm),data.toString('base64')),'base64');
					return encoding?hash.toString(encoding):hash;
				},
			};
			return object;
		},
		randomUUID:function(){
			const bytes=Buffer.from(__wasmNodeRandomBytesBase64(16),'base64');
			bytes[6]=(bytes[6]&15)|64;
			bytes[8]=(bytes[8]&63)|128;
			const hex=bytes.toString('hex');
			return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
		},
		timingSafeEqual:function(left,right){
			if(left.length!==right.length){
				return false;
			}
			let diff=0;
			for(let i=0;i<left.length;i++){
				diff|=left[i]^right[i];
			}
			return diff===0;
		},
	};
	const timerQueue=[];
	let timerId=1;
	function scheduleTimer(callback,args,repeat){
		if(typeof callback!=='function'){
			throw new TypeError('Callback must be a function');
		}
		const entry={
			id:timerId++,
			cancelled:false,
			ref:function(){
				return this;
			},
			unref:function(){
				return this;
			},
			refresh:function(){
				return this;
			},
		};
		function run(){
			if(entry.cancelled){
				return;
			}
			callback.apply(null,args);
			if(repeat&&!entry.cancelled){
				Promise.resolve().then(run);
			}
		}
		Promise.resolve().then(run);
		return entry;
	}
	const timers={
		setTimeout:function(callback){
			return scheduleTimer(callback,Array.prototype.slice.call(arguments,2),false);
		},
		setInterval:function(callback){
			return scheduleTimer(callback,Array.prototype.slice.call(arguments,2),true);
		},
		setImmediate:function(callback){
			return scheduleTimer(callback,Array.prototype.slice.call(arguments,1),false);
		},
		clearTimeout:function(entry){
			if(entry&&typeof entry==='object'){
				entry.cancelled=true;
			}
		},
		clearInterval:function(entry){
			timers.clearTimeout(entry);
		},
		clearImmediate:function(entry){
			timers.clearTimeout(entry);
		},
	};
	function makeFakeServer(handler){
		const server=new EventEmitter();
		let listenPort=0;
		if(typeof handler==='function'){
			server.on('request',handler);
		}
		server.listen=function(port,host,callback){
			if(typeof port==='function'){
				callback=port;
				port=0;
			}else if(typeof host==='function'){
				callback=host;
			}
			listenPort=typeof port==='number'?port:0;
			process.nextTick(function(){
				if(typeof callback==='function'){
					callback();
				}
				server.emit('listening');
			});
			return server;
		};
		server.close=function(callback){
			process.nextTick(function(){
				server.emit('close');
				if(typeof callback==='function'){
					callback();
				}
			});
			return server;
		};
		server.address=function(){
			return{address:'127.0.0.1',family:'IPv4',port:listenPort};
		};
		return server;
	}
	function makeFakeRequest(callback){
		const request=new EventEmitter();
		let ended=false;
		request.setTimeout=function(){return request;};
		request.setNoDelay=function(){return request;};
		request.setSocketKeepAlive=function(){return request;};
		request.write=function(){return true;};
		request.abort=function(){request.destroy();};
		request.destroy=function(error){
			if(error){
				request.emit('error',error);
			}
			request.emit('close');
			return request;
		};
		request.end=function(){
			if(ended){
				return request;
			}
			ended=true;
			process.nextTick(function(){
				const response=new EventEmitter();
				response.statusCode=200;
				response.statusMessage='OK';
				response.headers={};
				response.rawHeaders=[];
				response.setEncoding=function(){return response;};
				response.resume=function(){return response;};
				response.pause=function(){return response;};
				response.pipe=function(destination){
					process.nextTick(function(){
						response.emit('end');
					});
					return destination;
				};
				response.destroy=function(){
					response.emit('close');
					return response;
				};
				if(typeof callback==='function'){
					callback(response);
				}else{
					request.emit('response',response);
				}
				process.nextTick(function(){
					response.emit('end');
				});
			});
			return request;
		};
		return request;
	}
	const http={
		STATUS_CODES:{200:'OK',201:'Created',204:'No Content',301:'Moved Permanently',302:'Found',400:'Bad Request',401:'Unauthorized',403:'Forbidden',404:'Not Found',500:'Internal Server Error'},
		createServer:function(options,handler){
			if(typeof options==='function'){
				handler=options;
			}
			return makeFakeServer(handler);
		},
		request:function(options,callback){
			if(typeof options==='function'){
				callback=options;
			}
			return makeFakeRequest(callback);
		},
		get:function(options,callback){
			const request=http.request(options,callback);
			request.end();
			return request;
		},
		Agent:class Agent extends EventEmitter{},
	};
	http.globalAgent=new http.Agent();
	const https={
		STATUS_CODES:http.STATUS_CODES,
		createServer:function(options,handler){
			if(typeof options==='function'){
				handler=options;
			}
			return makeFakeServer(handler);
		},
		request:http.request,
		get:http.get,
		Agent:http.Agent,
	};
	https.globalAgent=new https.Agent();
	const net={
		createServer:function(options,handler){
			if(typeof options==='function'){
				handler=options;
			}
			return makeFakeServer(handler);
		},
		connect:function(options,callback){
			const socket=new EventEmitter();
			socket.connecting=false;
			socket.destroyed=false;
			socket.write=function(){return true;};
			socket.end=function(){socket.emit('end');return socket;};
			socket.setEncoding=function(){return socket;};
			socket.setTimeout=function(){return socket;};
			socket.setNoDelay=function(){return socket;};
			socket.setKeepAlive=function(){return socket;};
			socket.ref=function(){return socket;};
			socket.unref=function(){return socket;};
			socket.destroy=function(error){
				socket.destroyed=true;
				if(error){
					socket.emit('error',error);
				}
				socket.emit('close');
				return socket;
			};
			process.nextTick(function(){
				socket.emit('connect');
				socket.emit('ready');
				if(typeof callback==='function'){
					callback();
				}
			});
			return socket;
		},
		createConnection:function(){
			return net.connect.apply(net,arguments);
		},
		isIP:function(value){
			return net.isIPv4(value)?4:(net.isIPv6(value)?6:0);
		},
		isIPv4:function(value){
			return/^\d{1,3}(\.\d{1,3}){3}$/.test(String(value));
		},
		isIPv6:function(value){
			return String(value).indexOf(':')!==-1;
		},
	};
	net.Socket=class Socket extends EventEmitter{};
	const tls={
		createServer:function(options,handler){
			if(typeof options==='function'){
				handler=options;
			}
			return makeFakeServer(handler);
		},
		connect:net.connect,
		createSecureContext:function(){
			return{};
		},
	};
	const dns={
		lookup:function(hostname,options,callback){
			if(typeof options==='function'){
				callback=options;
				options={};
			}
			process.nextTick(function(){
				callback(null,'127.0.0.1',4);
			});
		},
		resolve:function(hostname,callback){
			process.nextTick(function(){
				callback(null,['127.0.0.1']);
			});
		},
		resolve4:function(hostname,callback){
			process.nextTick(function(){
				callback(null,['127.0.0.1']);
			});
		},
		resolve6:function(hostname,callback){
			process.nextTick(function(){
				callback(null,['::1']);
			});
		},
	};
	dns.promises={
		lookup:function(){
			return Promise.resolve({address:'127.0.0.1',family:4});
		},
		resolve:function(){
			return Promise.resolve(['127.0.0.1']);
		},
	};
	class FakeChildProcess extends EventEmitter{
		constructor(){
			super();
			this.pid=0;
			this.stdout=new Readable();
			this.stderr=new Readable();
			this.stdin=new Writable();
		}
		kill(){
			return true;
		}
		disconnect(){
			return this;
		}
		send(){
			return false;
		}
	}
	const child_process={
		spawn:function(){
			const child=new FakeChildProcess();
			process.nextTick(function(){
				child.stdout.push(null);
				child.stderr.push(null);
				child.emit('exit',0,null);
				child.emit('close',0,null);
			});
			return child;
		},
		exec:function(command,options,callback){
			if(typeof options==='function'){
				callback=options;
			}
			const child=new FakeChildProcess();
			process.nextTick(function(){
				child.stdout.push(null);
				child.stderr.push(null);
				child.emit('exit',0,null);
				child.emit('close',0,null);
				if(typeof callback==='function'){
					callback(null,'','');
				}
			});
			return child;
		},
		execFile:function(){
			return child_process.exec.apply(child_process,arguments);
		},
		execSync:function(){
			return'';
		},
		spawnSync:function(){
			return{status:0,stdout:Buffer.alloc(0),stderr:Buffer.alloc(0),output:[null,Buffer.alloc(0),Buffer.alloc(0)],error:null};
		},
		fork:function(){
			return child_process.spawn();
		},
	};
	const worker_threads={
		isMainThread:true,
		parentPort:null,
		workerData:null,
		threadId:0,
		Worker:class Worker extends EventEmitter{
			constructor(){
				super();
				this.threadId=0;
			}
			postMessage(){}
			terminate(){
				return Promise.resolve(0);
			}
			ref(){
				return this;
			}
			unref(){
				return this;
			}
		},
	};
	const dgram={
		createSocket:function(){
			const socket=new EventEmitter();
			socket.bind=function(port,address,callback){
				if(typeof port==='function'){
					callback=port;
				}else if(typeof address==='function'){
					callback=address;
				}
				process.nextTick(function(){
					socket.emit('listening');
					if(typeof callback==='function'){
						callback();
					}
				});
				return socket;
			};
			socket.send=function(){};
			socket.close=function(callback){
				process.nextTick(function(){
					socket.emit('close');
					if(typeof callback==='function'){
						callback();
					}
				});
				return socket;
			};
			socket.address=function(){
				return{address:'0.0.0.0',family:'IPv4',port:0};
			};
			socket.setBroadcast=function(){return socket;};
			socket.setTTL=function(){return socket;};
			socket.ref=function(){return socket;};
			socket.unref=function(){return socket;};
			return socket;
		},
	};
	function urlFormat(value){
		const protocol=value.protocol?(String(value.protocol).slice(-1)===':'?String(value.protocol):String(value.protocol)+':'):'';
		const auth=value.auth?String(value.auth)+'@':'';
		const host=value.host||((value.hostname||'')+(value.port?':'+value.port:''));
		const pathname=value.pathname||'/';
		const search=value.search!==undefined?String(value.search):(value.query&&typeof value.query==='object'?'?'+querystring.stringify(value.query):'');
		const hashValue=value.hash?String(value.hash):'';
		const hash=hashValue&&hashValue.charAt(0)!=='#'?'#'+hashValue:hashValue;
		return(protocol?protocol+'//':'')+auth+host+pathname+search+hash;
	}
	function parseUrl(value){
		const parts=__wasmNodeParseUrl(String(value));
		if(!parts){
			return null;
		}
		const protocol=parts.scheme?parts.scheme+':':'';
		const auth=parts.user?(parts.user+(parts.pass?':'+parts.pass:'')):null;
		const host=parts.host||'';
		const hostname=host.replace(/:\d+$/,'');
		const port=parts.port!==undefined?String(parts.port):null;
		const pathname=parts.path||'/';
		const search=parts.query!==undefined?'?'+parts.query:'';
		const hash=parts.fragment!==undefined?'#'+parts.fragment:'';
		const query=parts.query?querystring.parse(parts.query):{};
		const resolved=urlFormat({protocol:protocol,host:host,pathname:pathname,search:search,hash:hash});
		const href=(protocol?protocol+'//':'')+(auth?auth+'@':'')+host+pathname+search+hash;
		return{protocol:protocol,host:host,hostname:hostname,port:port,path:pathname+search,pathname:pathname,search:search,query:query,hash:hash,href:href||resolved,auth:auth};
	}
	class URLValue{
		constructor(input){
			const parsed=parseUrl(input);
			if(!parsed){
				throw new TypeError('Invalid URL: '+input);
			}
			this.protocol=parsed.protocol;
			this.host=parsed.host;
			this.hostname=parsed.hostname;
			this.port=parsed.port||'';
			this.pathname=parsed.pathname;
			this.search=parsed.search;
			this.query=parsed.query;
			this.hash=parsed.hash;
			this.href=parsed.href;
		}
		toString(){
			return this.href;
		}
	}
	const urlModule={
		parse:parseUrl,
		format:urlFormat,
		URL:URLValue,
		resolve:function(from,to){
			const target=String(to);
			if(target.charAt(0)==='/'||/^[a-z]+:/i.test(target)){
				return target;
			}
			return String(from).replace(/[^/]*$/,'')+target;
		},
	};
	const zlib={
		gzipSync:function(data){return Buffer.from(data);},
		gunzipSync:function(data){return Buffer.from(data);},
		deflateSync:function(data){return Buffer.from(data);},
		inflateSync:function(data){return Buffer.from(data);},
		brotliCompressSync:function(data){return Buffer.from(data);},
		brotliDecompressSync:function(data){return Buffer.from(data);},
		gzip:function(data,options,callback){
			if(typeof options==='function'){
				callback=options;
			}
			process.nextTick(function(){callback(null,Buffer.from(data));});
		},
		gunzip:function(data,options,callback){
			if(typeof options==='function'){
				callback=options;
			}
			process.nextTick(function(){callback(null,Buffer.from(data));});
		},
		deflate:function(data,options,callback){
			if(typeof options==='function'){
				callback=options;
			}
			process.nextTick(function(){callback(null,Buffer.from(data));});
		},
		inflate:function(data,options,callback){
			if(typeof options==='function'){
				callback=options;
			}
			process.nextTick(function(){callback(null,Buffer.from(data));});
		},
	};
	class StringDecoder{
		constructor(encoding){
			this.encoding=normalizeEncoding(encoding||'utf8');
		}
		write(value){
			const buffer=Buffer.isBuffer(value)?value:Buffer.from(String(value));
			return buffer.toString(this.encoding);
		}
		end(){
			return'';
		}
	}
	const string_decoder={StringDecoder:StringDecoder};
	const cluster=new EventEmitter();
	cluster.isPrimary=true;
	cluster.isMaster=true;
	cluster.isWorker=false;
	cluster.workers={};
	cluster.fork=function(){
		return child_process.spawn();
	};
	const http2={
		createServer:http.createServer,
		createSecureServer:https.createServer,
		connect:function(url,callback){
			const socket=net.connect(null,callback);
			return socket;
		},
		constants:{HTTP2_HEADER_STATUS:':status',HTTP2_HEADER_METHOD:':method',HTTP2_HEADER_PATH:':path'},
	};
	const readline={
		createInterface:function(){
			const iface=new EventEmitter();
			iface.question=function(text,callback){
				if(typeof callback==='function'){
					process.nextTick(function(){
						callback('');
					});
				}
			};
			iface.prompt=function(){};
			iface.setPrompt=function(){return iface;};
			iface.close=function(){
				iface.emit('close');
				return iface;
			};
			iface.pause=function(){return iface;};
			iface.resume=function(){return iface;};
			iface.write=function(){return true;};
			return iface;
		},
	};
	const tty={
		isatty:function(){return false;},
		ReadStream:Readable,
		WriteStream:Writable,
	};
	const perf_hooks={
		performance:{
			now:function(){return Date.now();},
			timeOrigin:0,
		},
		PerformanceObserver:class PerformanceObserver extends EventEmitter{
			observe(){}
			disconnect(){}
		},
	};
	const moduleModule={
		builtinModules:['assert','buffer','child_process','cluster','console','crypto','dgram','dns','events','fs','fs/promises','http','http2','https','module','net','os','path','perf_hooks','process','querystring','readline','stream','string_decoder','timers','tls','tty','url','util','worker_threads','zlib'],
		Module:class Module{},
		createRequire:function(){
			return makeRequire(process.cwd());
		},
	};
	const coreModules={
		fs:fs,
		'fs/promises':fs.promises,
		path:path,
		process:process,
		console:console,
		buffer:{Buffer:Buffer},
		events:events,
		util:util,
		os:os,
		querystring:querystring,
		assert:assert,
		stream:streamModule,
		crypto:crypto,
		timers:timers,
		http:http,
		https:https,
		http2:http2,
		net:net,
		tls:tls,
		dns:dns,
		child_process:child_process,
		worker_threads:worker_threads,
		dgram:dgram,
		zlib:zlib,
		string_decoder:string_decoder,
		cluster:cluster,
		readline:readline,
		tty:tty,
		url:urlModule,
		module:moduleModule,
		perf_hooks:perf_hooks,
	};
	const moduleCache=Object.create(null);
	let mainModule=null;
	function isFile(filename){
		if(!__wasmNodeExists(filename)){
			return false;
		}
		const stat=__wasmNodeStat(filename);
		return Boolean(stat&&stat.isFile);
	}
	function isDirectory(filename){
		if(!__wasmNodeExists(filename)){
			return false;
		}
		const stat=__wasmNodeStat(filename);
		return Boolean(stat&&stat.isDirectory);
	}
	function readSource(filename){
		return Buffer.from(__wasmNodeReadFileBase64(filename),'base64').toString('utf8');
	}
	function tryFile(filename){
		if(isFile(filename)){
			return filename;
		}
		if(isDirectory(filename)){
			const pkg=path.join(filename,'package.json');
			if(isFile(pkg)){
				let json=null;
				try{
					json=JSON.parse(readSource(pkg));
				}catch(e){
					json=null;
				}
				if(json&&typeof json.main==='string'){
					const target=path.resolve(filename,json.main);
					if(target!==filename){
						const resolved=tryFile(target);
						if(resolved){
							return resolved;
						}
					}
				}
			}
			const indexJs=path.join(filename,'index.js');
			if(isFile(indexJs)){
				return indexJs;
			}
			const indexJson=path.join(filename,'index.json');
			if(isFile(indexJson)){
				return indexJson;
			}
		}
		if(isFile(filename+'.js')){
			return filename+'.js';
		}
		if(isFile(filename+'.json')){
			return filename+'.json';
		}
		return null;
	}
	function resolveFile(request,fromDir){
		const base=path.resolve(fromDir,request);
		const found=tryFile(base);
		if(found){
			return found;
		}
		if(request.charAt(0)!=='.'&&request.charAt(0)!=='/'){
			let dir=fromDir;
			while(true){
				const hit=tryFile(path.join(dir,'node_modules',request));
				if(hit){
					return hit;
				}
				const parent=path.dirname(dir);
				if(parent===dir){
					break;
				}
				dir=parent;
			}
		}
		throw new Error("Cannot find module '"+request+"' from '"+fromDir+"'");
	}
	function makeRequire(fromDir){
		const require=function(request){
			let name=String(request);
			if(name.slice(0,5)==='node:'){
				name=name.slice(5);
			}
			if(Object.prototype.hasOwnProperty.call(coreModules,name)){
				return coreModules[name];
			}
			return loadModule(resolveFile(name,fromDir),false).exports;
		};
		require.resolve=function(request){
			let name=String(request);
			if(name.slice(0,5)==='node:'){
				name=name.slice(5);
			}
			if(Object.prototype.hasOwnProperty.call(coreModules,name)){
				return name;
			}
			return resolveFile(name,fromDir);
		};
		require.cache=moduleCache;
		Object.defineProperty(require,'main',{
			get:function(){
				return mainModule;
			},
			enumerable:true,
		});
		return require;
	}
	function loadModule(filename,isMain){
		filename=path.resolve(filename);
		if(moduleCache[filename]){
			return moduleCache[filename];
		}
		const module={
			id:isMain?'.':filename,
			filename:filename,
			exports:{},
			loaded:false,
			parent:null,
			children:[],
		};
		moduleCache[filename]=module;
		if(isMain){
			mainModule=module;
		}
		try{
			if(/\.json$/i.test(filename)){
				module.exports=JSON.parse(readSource(filename));
			}else{
				let source=readSource(filename);
				if(source.charCodeAt(0)===0xFEFF){
					source=source.slice(1);
				}
				if(source.slice(0,2)==='#!'){
					source='//'+source;
				}
				const wrapper=new Function('exports','require','module','__filename','__dirname',source+'\n//# sourceURL='+filename);
				const require=makeRequire(path.dirname(filename));
				wrapper.call(module.exports,module.exports,require,module,filename,path.dirname(filename));
			}
			module.loaded=true;
			return module;
		}catch(e){
			delete moduleCache[filename];
			if(isMain){
				mainModule=null;
			}
			throw e;
		}
	}
	function safeResult(value){
		if(value===undefined){
			return null;
		}
		try{
			return JSON.parse(JSON.stringify(value));
		}catch(e){
			return null;
		}
	}
	function __wasmNodeRun(entry,args){
		const filename=path.resolve(process.cwd(),String(entry));
		process.argv=[config.execPath||'wasm-node',filename].concat(Array.isArray(args)?args.map(String):[]);
		process.exitCode=undefined;
		mainModule=null;
		const module=loadModule(filename,true);
		return safeResult(module.exports);
	}
	function __wasmNodeEval(source,filename){
		filename=filename||'eval.js';
		const resolved=path.resolve(process.cwd(),String(filename));
		const module={
			id:resolved,
			filename:resolved,
			exports:{},
			loaded:false,
			parent:null,
			children:[],
		};
		const require=makeRequire(path.dirname(resolved));
		const exports=module.exports;
		const __filename=resolved;
		const __dirname=path.dirname(resolved);
		const result=eval(String(source));
		module.loaded=true;
		if(result&&typeof result.then==='function'){
			return result.then(safeResult);
		}
		return safeResult(result===undefined?module.exports:result);
	}
	globalThis.Buffer=Buffer;
	globalThis.process=process;
	globalThis.console=console;
	globalThis.global=globalThis;
	globalThis.path=path;
	globalThis.setTimeout=timers.setTimeout;
	globalThis.clearTimeout=timers.clearTimeout;
	globalThis.setInterval=timers.setInterval;
	globalThis.clearInterval=timers.clearInterval;
	globalThis.setImmediate=timers.setImmediate;
	globalThis.clearImmediate=timers.clearImmediate;
	globalThis.require=makeRequire(process.cwd());
	globalThis.__wasmNodeCoreModules=coreModules;
	globalThis.__wasmNodeImportCommonJS=function(filename){
		return loadModule(path.resolve(String(filename)),false).exports;
	};
	globalThis.__wasmNodePrepareRun=function(entry,args){
		const filename=path.resolve(process.cwd(),String(entry));
		process.argv=[config.execPath||'wasm-node',filename].concat(Array.isArray(args)?args.map(String):[]);
		process.exitCode=undefined;
		mainModule=null;
		return null;
	};
	globalThis.__wasmNodeRun=__wasmNodeRun;
	globalThis.__wasmNodeEval=__wasmNodeEval;
})();
