try{var t=localStorage.getItem('yd-theme');document.documentElement.dataset.theme=t||'light';var l=localStorage.getItem('yd-lang');if(l){document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr'}}catch(e){}
;(function(){if(typeof document==='undefined')return;var h=document.documentElement;h.setAttribute('data-ran',(h.getAttribute('data-ran')||'')+' boot');
/* Never show error text to visitors. A failed image is hidden (its alt text stays); real errors go to the console only. */
window.addEventListener('error',function(e){var t=e.target;try{if(t&&t.tagName==='IMG'){t.style.visibility='hidden';return}if(window.console)console.warn('yd:',e.message||(t&&(t.src||t.href))||'error')}catch(x){}},true);
window.addEventListener('unhandledrejection',function(e){try{if(window.console)console.warn('yd: promise',e.reason)}catch(x){}});})();
