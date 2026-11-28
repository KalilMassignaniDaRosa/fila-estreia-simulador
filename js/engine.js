/* Motor da simulação: fila na estreia (sessão 00:01) — Monte Carlo com tabelas de números aleatórios 1..1000.
 * Funciona em Node (module.exports) e no navegador (window.CinemaSim).
 * Tempo em segundos; t = 0 é 00:01. Chegadas entre -5400 (22:31) e -300 (23:56).
 */
(function (root) {
  'use strict';

  // ---------- Tabelas (Monte Carlo): [nAleatMin, nAleatMax, ...parâmetros] ----------
  var TAB_CHEGADA = [ // minutos antes da sessão (uniforme na faixa): [n1, n2, minLo, minHi]
    [1, 100, 60, 90], [101, 300, 45, 60], [301, 650, 30, 45], [651, 900, 15, 30], [901, 1000, 5, 15]
  ];
  var TAB_GRUPO = [[1, 250, 1], [251, 700, 2], [701, 850, 3], [851, 1000, 4]];
  var TAB_BOMB = [ // segundos de atendimento por pedido (uniforme na faixa)
    [1, 200, 30, 45], [201, 550, 45, 75], [551, 800, 75, 105], [801, 950, 105, 150], [951, 1000, 150, 240]
  ];
  var COMPRA_MAX = 650;          // números 1..650 compram (65%)
  var COMPARECIMENTO = 0.92;
  var PORTARIA_N = 2, PORT_MIN = 5, PORT_MAX = 10;   // s por pessoa
  var WALK_MIN = 60, WALK_MAX = 120;                 // s
  var T_TOTAL = 5400;

  var CAPACIDADE = 497, OCUPADAS_OBS = 309;          // dado real (prints de 27/11/2026)
  var CENARIOS = { obs: 309, c85: Math.round(0.85 * CAPACIDADE), c100: CAPACIDADE }; // 309, 422, 497

  // ---------- Gerador com semente (mulberry32) ----------
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sortearNumero(r) { return 1 + Math.floor(r() * 1000); }
  function faixa(tab, n) { for (var i = 0; i < tab.length; i++) if (n >= tab[i][0] && n <= tab[i][1]) return tab[i]; return tab[tab.length - 1]; }
  function uni(r, a, b) { return a + r() * (b - a); }

  // ---------- Geração dos grupos (todos os sorteios feitos de antemão) ----------
  function gerarGrupos(ingressos, r, comparecimento) {
    var presentes = Math.round(ingressos * (comparecimento == null ? COMPARECIMENTO : comparecimento));
    var grupos = [], soma = 0, id = 0;
    while (soma < presentes) {
      var nGr = sortearNumero(r);
      var tam = faixa(TAB_GRUPO, nGr)[2];
      if (soma + tam > presentes) tam = presentes - soma;
      var nCheg = sortearNumero(r), fc = faixa(TAB_CHEGADA, nCheg);
      var tArr = -Math.round(uni(r, fc[2], fc[3]) * 60);
      var nCompra = sortearNumero(r), compra = nCompra <= COMPRA_MAX;
      var nBomb = sortearNumero(r), fb = faixa(TAB_BOMB, nBomb);
      var svc = Math.round(uni(r, fb[2], fb[3]));
      var port = 0; for (var k = 0; k < tam; k++) port += Math.round(uni(r, PORT_MIN, PORT_MAX));
      var walk = Math.round(uni(r, WALK_MIN, WALK_MAX));
      grupos.push({ id: ++id, tam: tam, nCheg: nCheg, tArr: tArr, nCompra: nCompra, compra: compra,
                    nBomb: nBomb, svc: svc, port: port, walk: walk });
      soma += tam;
    }
    return { grupos: grupos, presentes: presentes };
  }

  // ---------- Fila FIFO com c atendentes ----------
  function atenderFIFO(itens, c) { // itens: [{ready, svc, ref}] -> preenche ref.ini/ref.fim; devolve ocupação por servidor
    var livre = []; for (var i = 0; i < c; i++) livre.push(-1e9);
    itens.sort(function (a, b) { return a.ready - b.ready || a.ref.id - b.ref.id; });
    for (var j = 0; j < itens.length; j++) {
      var it = itens[j], m = 0;
      for (var s = 1; s < c; s++) if (livre[s] < livre[m]) m = s;
      var ini = Math.max(it.ready, livre[m]);
      it.ini = ini; it.fim = ini + it.svc; livre[m] = it.fim;
      it.srv = m;
    }
    return itens;
  }

  // ---------- Simulação completa de um cenário ----------
  function simular(base, c) {
    var gs = base.grupos.map(function (g) { return Object.assign({}, g); });
    var compram = gs.filter(function (g) { return g.compra; });
    var itB = compram.map(function (g) { return { ready: g.tArr, svc: g.svc, ref: g }; });
    atenderFIFO(itB, c);
    var somaFila = 0, svcTotal = 0;
    itB.forEach(function (it) { it.ref.bIni = it.ini; it.ref.bFim = it.fim; it.ref.fila = it.ini - it.ref.tArr; somaFila += it.ref.fila; svcTotal += it.svc; it.ref.srvB = it.srv; });
    // fila máxima (grupos esperando ao mesmo tempo)
    var filaMax = 0;
    for (var i = 0; i < itB.length; i++) {
      if (itB[i].ref.fila <= 0) continue;
      var t = itB[i].ref.tArr, n = 0;
      for (var j = 0; j <= i; j++) if (itB[j].ini > t) n++;
      if (n > filaMax) filaMax = n;
    }
    // portaria
    var itP = gs.map(function (g) { return { ready: g.compra ? g.bFim : g.tArr, svc: g.port, ref: g }; });
    atenderFIFO(itP, PORTARIA_N);
    var atrasados = 0;
    itP.forEach(function (it) {
      var g = it.ref; g.pIni = it.ini; g.pFim = it.fim; g.filaP = it.ini - it.ready;
      g.senta = it.fim + g.walk; g.atrasado = g.senta > 0; if (g.atrasado) atrasados += g.tam;
    });
    var orders = compram.length;
    return {
      grupos: gs, pedidos: orders, c: c,
      TF: orders ? somaFila / orders : 0,
      NF: somaFila / T_TOTAL,
      filaMax: filaMax,
      atrasadosPct: 100 * atrasados / base.presentes,
      atrasados: atrasados, presentes: base.presentes,
      rho: svcTotal / (c * T_TOTAL)
    };
  }

  // ---------- Réplicas (Monte Carlo) ----------
  function replicar(ingressos, cs, nReps, seedBase) {
    var acc = {}; cs.forEach(function (c) { acc[c] = { TF: [], NF: [], filaMax: [], atrasadosPct: [], rho: [] }; });
    for (var r = 0; r < nReps; r++) {
      var base = gerarGrupos(ingressos, rng((seedBase || 0) + r + 1));
      cs.forEach(function (c) {
        var s = simular(base, c);
        ['TF', 'NF', 'filaMax', 'atrasadosPct', 'rho'].forEach(function (k) { acc[c][k].push(s[k]); });
      });
    }
    var out = {};
    cs.forEach(function (c) {
      out[c] = {};
      Object.keys(acc[c]).forEach(function (k) {
        var v = acc[c][k], n = v.length, m = v.reduce(function (a, b) { return a + b; }, 0) / n;
        var sd = Math.sqrt(v.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / (n - 1));
        out[c][k] = { mean: m, ic95: 1.96 * sd / Math.sqrt(n) };
      });
    });
    return out;
  }

  function relogio(t) { // t em s relativo a 00:01 -> "hh:mm:ss"
    var s = 60 + t; if (s < 0) s += 86400;
    var h = Math.floor(s / 3600) % 24, m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }

  var API = {
    TAB_CHEGADA: TAB_CHEGADA, TAB_GRUPO: TAB_GRUPO, TAB_BOMB: TAB_BOMB, COMPRA_MAX: COMPRA_MAX,
    COMPARECIMENTO: COMPARECIMENTO, PORTARIA_N: PORTARIA_N, T_TOTAL: T_TOTAL,
    CAPACIDADE: CAPACIDADE, OCUPADAS_OBS: OCUPADAS_OBS, CENARIOS: CENARIOS,
    rng: rng, sortearNumero: sortearNumero, gerarGrupos: gerarGrupos, atenderFIFO: atenderFIFO,
    simular: simular, replicar: replicar, relogio: relogio
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CinemaSim = API;
})(typeof window !== 'undefined' ? window : this);

