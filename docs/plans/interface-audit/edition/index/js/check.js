// check — mockup.html main script lines 729-729
const check=(key,name,text)=>`<label class="row"><span class="copy"><b>${name}</b><small>${text}</small></span><input type="checkbox" data-toggle="${key}" ${db[key]?'checked':''}></label>`
