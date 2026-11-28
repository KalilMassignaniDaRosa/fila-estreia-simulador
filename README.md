# Fila da Estreia 00:01

Simulador web da fila da bomboniere e da portaria do Cine Gracher Havan Joaçaba na estreia de *Vingadores: Doutor Destino* (sessão de 16/12/2026 às 00:01). Mostra, de forma animada, quantos atendentes são necessários para que todo o público esteja sentado antes do filme começar, com 62%, 85% ou 100% de ocupação.

Trabalho da disciplina de Modelagem e Simulação de Sistemas (UNOESC).

**Acesse:** https://kalilmassignanidarosa.github.io/fila-estreia-simulador/

## Como foi modelado

Simulação de eventos discretos pelo método Monte Carlo: chegadas, tamanho dos grupos, compra e tempo de atendimento são sorteados em tabelas de números aleatórios de 1 a 1000, e cada um dos 12 cenários (1 a 4 atendentes × 3 ocupações) foi repetido 1000 vezes com gerador de semente fixa.

## Como rodar localmente

Não há build nem dependências. Basta abrir o `index.html` no navegador ou servir a pasta:

```
python3 -m http.server
```

e acessar http://localhost:8000.

## Estrutura

- `index.html`: página
- `css/style.css`: estilos
- `js/engine.js`: motor da simulação (sem DOM; também funciona no Node com `require`)
- `js/resultados.js`: médias das 1000 repetições dos 12 cenários
- `js/app.js`: interface, animação no canvas e gráfico
