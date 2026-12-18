// duration — mockup.html main script lines 126-126
const duration=t=>t>=86400?Math.round(t/86400)+'d':t>=3600?Math.ceil(t/3600)+'h':t>=60?Math.ceil(t/60)+'m':t>0?t+'s':'Now'
