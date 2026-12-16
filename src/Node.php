<?php
declare(strict_types=1);
namespace NodeJS;
use QuickJS\QuickJS;
use QuickJS\QuickJSException;
final class Node{
	private const CORE_EXPORTS=[
		'assert'=>['ok','equal','strictEqual','notStrictEqual','deepStrictEqual','throws','fail'],
		'buffer'=>['Buffer'],
		'child_process'=>['spawn','exec','execFile','execSync','spawnSync','fork'],
		'cluster'=>['fork','isPrimary','isMaster','isWorker','workers'],
		'console'=>['log','info','debug','warn','error'],
		'crypto'=>['randomBytes','createHash','randomUUID','timingSafeEqual'],
		'dgram'=>['createSocket'],
		'dns'=>['lookup','resolve','resolve4','resolve6','promises'],
		'events'=>['EventEmitter','once'],
		'fs'=>['readFileSync','writeFileSync','appendFileSync','existsSync','mkdirSync','readdirSync','unlinkSync','renameSync','copyFileSync','statSync','promises','constants'],
		'fs/promises'=>['readFile','writeFile','appendFile','mkdir','readdir','unlink','rename','copyFile','stat'],
		'http'=>['createServer','request','get','Agent','globalAgent','STATUS_CODES'],
		'http2'=>['createServer','createSecureServer','connect','constants'],
		'https'=>['createServer','request','get','Agent','globalAgent','STATUS_CODES'],
		'module'=>['builtinModules','Module','createRequire'],
		'net'=>['createServer','connect','createConnection','isIP','isIPv4','isIPv6','Socket'],
		'os'=>['EOL','platform','arch','type','homedir','tmpdir','hostname','release','version','cpus','totalmem','freemem','uptime','loadavg','networkInterfaces'],
		'path'=>['sep','delimiter','normalize','join','resolve','dirname','basename','extname','isAbsolute','parse','format','relative','posix'],
		'perf_hooks'=>['performance','PerformanceObserver'],
		'process'=>['argv','argv0','execPath','env','platform','arch','pid','ppid','title','version','versions','cwd','chdir','exit','nextTick','stdout','stderr','stdin'],
		'querystring'=>['escape','unescape','parse','stringify'],
		'readline'=>['createInterface'],
		'stream'=>['Stream','Readable','Writable','Duplex','Transform','PassThrough','pipeline','finished'],
		'string_decoder'=>['StringDecoder'],
		'timers'=>['setTimeout','setInterval','setImmediate','clearTimeout','clearInterval','clearImmediate'],
		'tls'=>['createServer','connect','createSecureContext'],
		'tty'=>['isatty','ReadStream','WriteStream'],
		'url'=>['parse','format','resolve','URL'],
		'util'=>['format','inspect','promisify','callbackify','inherits','types'],
		'worker_threads'=>['isMainThread','parentPort','workerData','threadId','Worker'],
		'zlib'=>['gzipSync','gunzipSync','deflateSync','inflateSync','brotliCompressSync','brotliDecompressSync','gzip','gunzip','deflate','inflate'],
	];
	private ?int$exit_code=null;
	public static function create(?\Wasm\Runtime$engine=null,int$max_bytes=1048576,int$max_result_bytes=1048576,?int$fuel=null,?callable$factory=null):self{
		$js=QuickJS::create(engine:$engine,max_bytes:$max_bytes,max_result_bytes:$max_result_bytes,fuel:$fuel,factory:$factory);
		return new self($js);
	}
	private function __construct(private QuickJS$js){
		$this->registerHost();
		$env=[];
		foreach(getenv()as$key=>$value){
			if(is_string($key)&&is_string($value)&&preg_match('//u',$key)&&preg_match('//u',$value)){
				$env[$key]=$value;
			}
		}
		$family=strtolower(PHP_OS_FAMILY);
		$platform=match($family){
			'windows'=>'win32',
			'darwin'=>'darwin',
			default=>$family,
		};
		$machine=strtolower(php_uname('m'));
		$arch=match($machine){
			'x86_64','amd64'=>'x64',
			'aarch64','arm64'=>'arm64',
			'i386','i686','x86'=>'ia32',
			default=>$machine,
		};
		$this->js->set('__wasmNodeConfig',[
			'execPath'=>'wasm-node',
			'env'=>$env,
			'platform'=>$platform,
			'arch'=>$arch,
			'pid'=>getmypid(),
			'version'=>'v0.1.0',
			'versions'=>['wasm-node'=>'0.1.0','php'=>PHP_VERSION],
		]);
		$source=file_get_contents(__DIR__.'/bootstrap.js');
		if($source===false){
			throw new \RuntimeException('Missing Node bootstrap');
		}
		$this->js->eval($source."\nnull;");
		$this->js->set_module_loader(
			fn(string$name):?string=>$this->loadModuleSource($name),
			fn(string$importer,string$specifier):?string=>$this->normalizeModuleSpecifier($importer,$specifier)
		);
	}
	private function resolveEntryPath(string$file):?string{
		if(is_file($file)){
			return realpath($file)?:$file;
		}
		return null;
	}
	private function isModuleFile(string$path):bool{
		$ext=strtolower(pathinfo($path,PATHINFO_EXTENSION));
		if($ext==='mjs'){
			return true;
		}
		if($ext==='cjs'||$ext==='json'){
			return false;
		}
		if($ext!=='js'){
			return false;
		}
		$dir=dirname($path);
		while(true){
			$package=$dir.'/package.json';
			if(is_file($package)){
				$data=@json_decode((string)@file_get_contents($package),true);
				return is_array($data)&&($data['type']??'commonjs')==='module';
			}
			$parent=dirname($dir);
			if($parent===$dir){
				return false;
			}
			$dir=$parent;
		}
	}
	private function resolveFileOnly(string$path):?string{
		foreach([$path,$path.'.mjs',$path.'.js',$path.'.cjs',$path.'.json']as$candidate){
			if(is_file($candidate)){
				return realpath($candidate)?:$candidate;
			}
		}
		if(is_dir($path)){
			foreach(['index.mjs','index.js','index.cjs','index.json']as$name){
				$file=$path.'/'.$name;
				if(is_file($file)){
					return realpath($file)?:$file;
				}
			}
		}
		return null;
	}
	private function resolveExportTarget(string|array|null$target):?string{
		if(is_string($target)){
			return$target;
		}
		if(!is_array($target)){
			return null;
		}
		if(array_is_list($target)){
			foreach($target as$item){
				$result=$this->resolveExportTarget($item);
				if($result!==null){
					return$result;
				}
			}
			return null;
		}
		foreach(['import','default','require','node']as$key){
			if(isset($target[$key])){
				$result=$this->resolveExportTarget($target[$key]);
				if($result!==null){
					return$result;
				}
			}
		}
		foreach($target as$key=>$value){
			if(is_string($key)&&str_starts_with($key,'.')){
				$result=$this->resolveExportTarget($value);
				if($result!==null){
					return$result;
				}
			}
		}
		return null;
	}
	private function resolveModulePath(string$path):?string{
		$found=$this->resolveFileOnly($path);
		if($found!==null){
			return$found;
		}
		if(!is_dir($path)){
			return null;
		}
		$package=$path.'/package.json';
		if(is_file($package)){
			$data=@json_decode((string)@file_get_contents($package),true);
			if(is_array($data)){
				$targets=[];
				if(isset($data['exports'])){
					$targets[]=$this->resolveExportTarget($data['exports']);
				}
				foreach(['module','main']as$field){
					if(isset($data[$field])&&is_string($data[$field])){
						$targets[]=$data[$field];
					}
				}
				foreach($targets as$target){
					if($target===null||$target===''||$target==='.'){
						continue;
					}
					$candidate=$this->resolveFileOnly($path.'/'.$target);
					if($candidate!==null){
						return$candidate;
					}
				}
			}
		}
		return null;
	}
	private function normalizeModuleSpecifier(string$importer,string$specifier):?string{
		$name=str_starts_with($specifier,'node:')?substr($specifier,5):$specifier;
		if(array_key_exists($name,self::CORE_EXPORTS)){
			return'wasm-node:core/'.$name;
		}
		if(str_starts_with($specifier,'file://')){
			return$this->resolveModulePath(rawurldecode(substr($specifier,7)));
		}
		$isAbsolute=str_starts_with($specifier,'/')||(bool)preg_match('~^[A-Za-z]:[\\\\/]~',$specifier);
		if(str_starts_with($specifier,'./')||str_starts_with($specifier,'../')||$isAbsolute){
			$base=$isAbsolute?$specifier:dirname($importer).'/'.$specifier;
			return$this->resolveModulePath($base);
		}
		$dir=dirname($importer);
		while(true){
			$resolved=$this->resolveModulePath($dir.'/node_modules/'.$specifier);
			if($resolved!==null){
				return$resolved;
			}
			$parent=dirname($dir);
			if($parent===$dir){
				break;
			}
			$dir=$parent;
		}
		return null;
	}
	private function coreModuleSource(string$name):string{
		$exports=self::CORE_EXPORTS[$name];
		$source='const __m=globalThis.__wasmNodeCoreModules['.json_encode($name,JSON_THROW_ON_ERROR).'];';
		$source.="\nexport default ".($name==='events'?'__m.EventEmitter':'__m').";";
		foreach($exports as$export){
			$source.="\nexport const ".$export.'=__m['.json_encode($export,JSON_THROW_ON_ERROR).'];';
		}
		return$source;
	}
	private function commonJsModuleSource(string$path,string$source):string{
		$names=[];
		if(preg_match_all('/\b(?:exports|module\.exports)\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/',$source,$matches)){
			$names=array_values(array_unique($matches[1]));
		}
		$code='const __m=globalThis.__wasmNodeImportCommonJS('.json_encode($path,JSON_THROW_ON_ERROR).');';
		$code.="\nexport default __m;";
		foreach($names as$name){
			if($name==='default'){
				continue;
			}
			$code.="\nexport const ".$name.'=__m['.json_encode($name,JSON_THROW_ON_ERROR).'];';
		}
		return$code;
	}
	private function loadModuleSource(string$name):?string{
		$prefix='wasm-node:core/';
		if(str_starts_with($name,$prefix)){
			$core=substr($name,strlen($prefix));
			return array_key_exists($core,self::CORE_EXPORTS)?$this->coreModuleSource($core):null;
		}
		if(!is_file($name)){
			return null;
		}
		$source=@file_get_contents($name);
		if($source===false){
			return null;
		}
		if($this->isModuleFile($name)){
			return$source;
		}
		if(strtolower(pathinfo($name,PATHINFO_EXTENSION))==='json'){
			return'export default JSON.parse('.json_encode($source,JSON_THROW_ON_ERROR).');';
		}
		return$this->commonJsModuleSource($name,$source);
	}
	private function registerHost():void{
		$this->js->register_function('__wasmNodeReadFileBase64',function(string$path):string{
			if(!is_file($path)){
				throw new \RuntimeException("ENOENT: no such file or directory, open '".$path."'");
			}
			$data=@file_get_contents($path);
			if($data===false){
				throw new \RuntimeException("EACCES: cannot read file '".$path."'");
			}
			return base64_encode($data);
		});
		$this->js->register_function('__wasmNodeWriteFileBase64',function(string$path,string$data):bool{
			$bytes=base64_decode($data,true);
			if($bytes===false){
				throw new \RuntimeException('Invalid base64 data');
			}
			if(@file_put_contents($path,$bytes)===false){
				throw new \RuntimeException("EACCES: cannot write file '".$path."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeExists',fn(string$path):bool=>file_exists($path));
		$this->js->register_function('__wasmNodeStat',function(string$path):?array{
			$stat=@stat($path);
			if($stat===false){
				return null;
			}
			return[
				'isFile'=>is_file($path),
				'isDirectory'=>is_dir($path),
				'size'=>$stat['size'],
				'mtimeMs'=>$stat['mtime']*1000.0,
			];
		});
		$this->js->register_function('__wasmNodeMkdir',function(string$path,bool$recursive):bool{
			if(is_dir($path)){
				if($recursive){
					return true;
				}
				throw new \RuntimeException("EEXIST: file already exists, mkdir '".$path."'");
			}
			if(!@mkdir($path,0777,$recursive)){
				throw new \RuntimeException("ENOENT: cannot create directory '".$path."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeReaddir',function(string$path):array{
			if(!is_dir($path)){
				throw new \RuntimeException("ENOENT: no such file or directory, scandir '".$path."'");
			}
			$items=@scandir($path);
			if($items===false){
				throw new \RuntimeException("EACCES: cannot read directory '".$path."'");
			}
			return array_values(array_filter($items,static fn(string$name):bool=>$name!=='.'&&$name!=='..'));
		});
		$this->js->register_function('__wasmNodeUnlink',function(string$path):bool{
			if(is_dir($path)){
				throw new \RuntimeException("EISDIR: illegal operation on a directory, unlink '".$path."'");
			}
			if(!file_exists($path)){
				throw new \RuntimeException("ENOENT: no such file or directory, unlink '".$path."'");
			}
			if(!@unlink($path)){
				throw new \RuntimeException("EACCES: cannot unlink '".$path."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeWrite',function(string$stream,string$text):bool{
			if($stream==='stderr'){
				fwrite(STDERR,$text);
			}else{
				echo$text;
			}
			return true;
		});
		$this->js->register_function('__wasmNodeCwd',function():string{
			$cwd=getcwd();
			if($cwd===false){
				throw new \RuntimeException('Cannot read current directory');
			}
			return$cwd;
		});
		$this->js->register_function('__wasmNodeChdir',function(string$path):bool{
			if(!@chdir($path)){
				throw new \RuntimeException("ENOENT: no such file or directory, chdir '".$path."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeRename',function(string$from,string$to):bool{
			if(!@rename($from,$to)){
				throw new \RuntimeException("Cannot rename '".$from."' to '".$to."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeCopyFile',function(string$from,string$to):bool{
			if(!@copy($from,$to)){
				throw new \RuntimeException("Cannot copy '".$from."' to '".$to."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeAppendFileBase64',function(string$path,string$data):bool{
			$bytes=base64_decode($data,true);
			if($bytes===false){
				throw new \RuntimeException('Invalid base64 data');
			}
			if(@file_put_contents($path,$bytes,FILE_APPEND)===false){
				throw new \RuntimeException("EACCES: cannot write file '".$path."'");
			}
			return true;
		});
		$this->js->register_function('__wasmNodeRandomBytesBase64',function(int$size):string{
			if($size<0||$size>1048576){
				throw new \InvalidArgumentException('Invalid random byte length');
			}
			return base64_encode(random_bytes($size));
		});
		$this->js->register_function('__wasmNodeHashBase64',function(string$algorithm,string$data):string{
			$bytes=base64_decode($data,true);
			if($bytes===false){
				throw new \InvalidArgumentException('Invalid base64 data');
			}
			$hash=@hash(strtolower($algorithm),$bytes,true);
			if($hash===false){
				throw new \RuntimeException('Unsupported hash algorithm: '.$algorithm);
			}
			return base64_encode($hash);
		});
		$this->js->register_function('__wasmNodeParseUrl',function(string$url):?array{
			$parts=@parse_url($url);
			return $parts===false?null:$parts;
		});
		$this->js->register_function('__wasmNodeSetExitCode',function(int$code):bool{
			$this->exit_code=$code;
			return true;
		});
	}
	public function run(string$file,array$argv=[]):mixed{
		$this->exit_code=null;
		$args=array_map('strval',array_values($argv));
		$entry=$this->resolveEntryPath($file);
		if($entry!==null&&$this->isModuleFile($entry)){
			$source=@file_get_contents($entry);
			if($source===false){
				throw new \RuntimeException('Cannot read module: '.$entry);
			}
			$prepare='__wasmNodePrepareRun('.json_encode($entry,JSON_THROW_ON_ERROR).','.json_encode($args,JSON_THROW_ON_ERROR).');null;';
			$this->js->eval($prepare);
			return $this->evaluateModule($source,$entry);
		}
		$expression='Promise.resolve(__wasmNodeRun('.json_encode($entry??$file,JSON_THROW_ON_ERROR).','.json_encode($args,JSON_THROW_ON_ERROR).'))';
		return $this->evaluate($expression);
	}
	public function eval(string$source,string$filename='eval.js'):mixed{
		$this->exit_code=null;
		$expression='Promise.resolve(__wasmNodeEval('.json_encode($source,JSON_THROW_ON_ERROR).','.json_encode($filename,JSON_THROW_ON_ERROR).'))';
		return $this->evaluate($expression);
	}
	private function drainJobs():void{
		$remaining=1000;
		while($remaining>0&&$this->js->has_pending_jobs()){
			$count=$this->js->run_pending_jobs(min($remaining,100));
			if($count<=0){
				break;
			}
			$remaining-=$count;
		}
	}
	private function evaluate(string$expression):mixed{
		try{
			$result=$this->js->eval_await($expression,1000);
			$this->drainJobs();
			return$result;
		}catch(QuickJSException$e){
			if($this->exit_code!==null&&str_contains($e->detail,'__wasmNodeExit')){
				return null;
			}
			throw$e;
		}
	}
	private function evaluateModule(string$source,string$filename):mixed{
		try{
			$result=$this->js->eval_module($source,1000,$filename);
			$this->drainJobs();
			return$result;
		}catch(QuickJSException$e){
			if($this->exit_code!==null&&str_contains($e->detail,'__wasmNodeExit')){
				return null;
			}
			throw$e;
		}
	}
	public function exit_code():int{
		return $this->exit_code??0;
	}
	public function close():void{
		$this->js->close();
	}
	public function __destruct(){
		try{
			$this->close();
		}catch(\Throwable){
		}
	}
}
