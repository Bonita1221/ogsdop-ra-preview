// Compatibility for PDF.js 5.6 in browsers without Map upsert methods.
// Keep the bundled PDF.js version and extraction behaviour unchanged.
export function installMapCompatibility(MapClass=Map){
 if(typeof MapClass.prototype.getOrInsertComputed==='function')return;
 Object.defineProperty(MapClass.prototype,'getOrInsertComputed',{
  configurable:true,writable:true,
  value:function(key,callback){
   if(typeof callback!=='function')throw new TypeError('The map initializer must be a function.');
   if(this.has(key))return this.get(key);
   const value=callback(key);this.set(key,value);return value;
  }
 });
}
installMapCompatibility();
