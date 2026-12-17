const KEY='devenglish-voice-off'
export function voiceDisabled():boolean {try{return localStorage.getItem(KEY)==='1'}catch{return false}}
export function setVoiceDisabled(disabled:boolean){try{localStorage.setItem(KEY,disabled?'1':'0')}catch{}}
