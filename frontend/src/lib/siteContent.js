export const contentText=(value,fallback)=>typeof value==='string'&&value.trim()?value.trim():fallback
export function contentImage(value,fallback=''){
  if(typeof value!=='string'||!value.trim())return fallback
  try{
    const source=value.trim()
    const api=new URL(import.meta.env.VITE_API_BASE_URL||window.location.origin,window.location.origin).origin
    const origin=source.startsWith('/uploads/')?api:window.location.origin
    const url=new URL(source,origin)
    if(url.protocol==='https:'||(url.protocol==='http:'&&url.origin===window.location.origin))return url.href
  }catch{ /* invalid image configured */ }
  return fallback
}
