// Offer a reload if an outdated bundle fails to start.
setTimeout(() => {
  const root = document.getElementById('root')
  if (!root || root.firstChild) return
  root.innerHTML = '<div class="crash"><p class="crash-t">Carregando demorou demais.</p><p>Toque para tentar de novo.</p><button>Recarregar</button></div>'
  root.querySelector('button').addEventListener('click', () => location.reload())
}, 10000)
