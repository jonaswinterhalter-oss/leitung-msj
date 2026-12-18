const TXT = {
  projekte: ['Projekte', 'Board mit Phasen Idee, Planung, Umsetzung und Abschluss, sechs Projektarten, Vorlagen, Meilensteine und Aufgaben pro Projekt.'],
  gespraeche: ['Gespräche', 'Gesprächsnotizen mit Vorlage, Pendenzen als Aufgaben, Export als Word und PDF, vertrauliche Notizen verschlüsselt.'],
  kontakte: ['Kontakte', 'Rolle, Funktion, Mail, Telefon und Notizen, verknüpft mit Gesprächen und Projekten, mit Import und Export.']
};
export function render(main, ctx) {
  const [t, d] = TXT[ctx.route];
  main.innerHTML = `<header class="head"><h1>${t}</h1></header>
  <section class="card"><p style="margin:0 0 6px"><b>Kommt mit Etappe 2 (Januar 2027).</b></p><p class="muted" style="margin:0">${d}</p></section>`;
}
