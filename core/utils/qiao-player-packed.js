'use strict';
const {Inflate}=require('./vendor/pako-inflate.min');
const ENCODING='qpav-byteplane-zlib-base64',MAGIC=0x56415051,MAX_BYTES=1950000,MAX_BASE64=2800000;
const cache=typeof WeakMap==='function'?new WeakMap():null;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const table=new Int16Array(128);for(let i=0;i<table.length;i++)table[i]=-1;for(let i=0;i<alphabet.length;i++)table[alphabet.charCodeAt(i)]=i;
function error(code){const e=new Error(code);e.code=code;return e;}
function bytes(value){
 if(value&&Object.prototype.toString.call(value)==='[object ArrayBuffer]')return new Uint8Array(value);
 if(value&&ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
 throw error('PLAYER_PACKED_BUFFER_INVALID');
}
function decodeBase64(text,wxApi){
 if(typeof text!=='string'||text.length>MAX_BASE64)throw error('PLAYER_PACKED_BASE64_LENGTH');
 if(!text.length)return new Uint8Array(0);
 if(text.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(text))throw error('PLAYER_PACKED_BASE64_INVALID');
 const pad=text.endsWith('==')?2:text.endsWith('=')?1:0,length=text.length/4*3-pad;
 if(pad===2&&(table[text.charCodeAt(text.length-3)]&15)||pad===1&&(table[text.charCodeAt(text.length-2)]&3))throw error('PLAYER_PACKED_BASE64_INVALID');
 if(wxApi&&typeof wxApi.base64ToArrayBuffer==='function')try{
  const native=bytes(wxApi.base64ToArrayBuffer(text));if(native.byteLength===length)return native;
 }catch(e){/* The deterministic decoder also supports old native hosts. */}
 const result=new Uint8Array(length);let at=0;
 for(let i=0;i<text.length;i+=4){
  const a=table[text.charCodeAt(i)],b=table[text.charCodeAt(i+1)],c=text[i+2]==='='?0:table[text.charCodeAt(i+2)],d=text[i+3]==='='?0:table[text.charCodeAt(i+3)],word=(a<<18)|(b<<12)|(c<<6)|d;
  if(at<length)result[at++]=word>>>16;if(at<length)result[at++]=word>>>8;if(at<length)result[at++]=word;
 }
 return result;
}
function decodePackedPlayerMesh(descriptor,wxApi){
 if(!descriptor||descriptor.encoding!==ENCODING||!Number.isInteger(descriptor.byteLength)||descriptor.byteLength<24||descriptor.byteLength>MAX_BYTES)throw error('PLAYER_PACKED_DESCRIPTOR_INVALID');
 const previous=cache&&cache.get(descriptor);
 if(previous&&previous.encoding===descriptor.encoding&&previous.byteLength===descriptor.byteLength&&previous.data===descriptor.data&&previous.sha256===descriptor.sha256)return previous.buffer;
 const compressed=decodeBase64(descriptor.data,wxApi);if(!compressed.length)throw error('PLAYER_PACKED_COMPRESSED_EMPTY');
 if(compressed.length<6||(compressed[0]&15)!==8||((compressed[0]<<8)|compressed[1])%31||compressed[1]&32)throw error('PLAYER_PACKED_ZLIB_HEADER');
 const planar=new Uint8Array(descriptor.byteLength);let written=0,adlerA=1,adlerB=0;
 try{
  const inflater=new Inflate({windowBits:15,chunkSize:Math.min(65536,descriptor.byteLength+1)});
  inflater.onData=chunk=>{
   if(written+chunk.length>planar.length)throw error('PLAYER_PACKED_OUTPUT_LIMIT');planar.set(chunk,written);written+=chunk.length;
   for(let start=0;start<chunk.length;start+=5552){const end=Math.min(start+5552,chunk.length);for(let i=start;i<end;i++){adlerA+=chunk[i];adlerB+=adlerA;}adlerA%=65521;adlerB%=65521;}
  };
  inflater.push(compressed,true);
  if(inflater.err||!inflater.ended||written!==planar.length||inflater.strm.avail_in!==0)throw error('PLAYER_PACKED_INFLATE_FAILED');
  const end=compressed.length,expected=((compressed[end-4]<<24)|(compressed[end-3]<<16)|(compressed[end-2]<<8)|compressed[end-1])>>>0;
  if((((adlerB<<16)|adlerA)>>>0)!==expected)throw error('PLAYER_PACKED_CHECKSUM');
 }catch(e){if(e&&e.code)throw e;throw error('PLAYER_PACKED_INFLATE_FAILED');}
 const header=new DataView(planar.buffer),count=header.getUint32(8,true),indices=header.getUint32(12,true);
 if(header.getUint32(0,true)!==MAGIC||header.getUint32(4,true)!==1||header.getUint32(16,true)!==10||header.getUint32(20,true)!==2)throw error('PLAYER_PACKED_HEADER_INVALID');
 if(!count||count>65535||!indices||indices%3||indices>120000||24+count*40+indices*2!==planar.length)throw error('PLAYER_PACKED_COUNTS_INVALID');
 const restored=new Uint8Array(planar.length);restored.set(planar.subarray(0,24));let at=24;
 for(let column=0;column<40;column++)for(let i=0;i<count;i++)restored[24+i*40+column]=planar[at++];
 const offset=24+count*40;for(let column=0;column<2;column++)for(let i=0;i<indices;i++)restored[offset+i*2+column]=planar[at++];
 if(at!==planar.length)throw error('PLAYER_PACKED_OUTPUT_LENGTH');
 if(cache)cache.set(descriptor,{encoding:descriptor.encoding,byteLength:descriptor.byteLength,data:descriptor.data,sha256:descriptor.sha256,buffer:restored.buffer});
 return restored.buffer;
}
module.exports={decodeBase64,decodePackedPlayerMesh};
