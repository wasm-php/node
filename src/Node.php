<?php
declare(strict_types=1);
namespace NodeJS;
use QuickJS\QuickJS;
use QuickJS\QuickJSException;
final class Node{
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
		$expression='Promise.resolve(__wasmNodeRun('.json_encode($file,JSON_THROW_ON_ERROR).','.json_encode($args,JSON_THROW_ON_ERROR).'))';
		return $this->evaluate($expression);
	}
	public function eval(string$source,string$filename='eval.js'):mixed{
		$this->exit_code=null;
		$expression='Promise.resolve(__wasmNodeEval('.json_encode($source,JSON_THROW_ON_ERROR).','.json_encode($filename,JSON_THROW_ON_ERROR).'))';
		return $this->evaluate($expression);
	}
	private function evaluate(string$expression):mixed{
		try{
			$result=$this->js->eval_await($expression,1000);
			$remaining=1000;
			while($remaining>0&&$this->js->has_pending_jobs()){
				$count=$this->js->run_pending_jobs(min($remaining,100));
				if($count<=0){
					break;
				}
				$remaining-=$count;
			}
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
