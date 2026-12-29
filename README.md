# Biologando 🧬

Site de atividades semanais de Biologia do Prof. Joallyson.

## O que o aluno faz
- Cria a conta (usuário, senha, turma e avatar) e espera o professor aprovar.
- Vê o painel com **Sinapses no banco**, **atividades feitas** e **sua média**.
- Junta Sinapses e troca por pontos extras (padrão: 100 sinapses = 2 pontos).
- Abas: **Atividades** (quiz com correção automática ou resposta escrita), **Vistos** (por bimestre e total no ano),
  **Pontos extras** (com extrato de moedas), **Notas**, **Pergunte** (dúvidas ao professor) e **Avisos**.

- Cria o próprio **avatar** (pele, cabelo, olhos, boca, acessório, roupa, estampa e fundo, ou sorteia).
- Vê as atividades da semana em cima e as **semanas anteriores** agrupadas embaixo.
- **Refaz** o quiz até 3 vezes (vale a melhor nota; só ganha Sinapses se a nota subir).
- Faz **provas**: uma questão por vez, com tempo, ordem sorteada e uma só tentativa.
- Recebe **notificações no celular** de avisos e atividades novas, mesmo com o site fechado.
- Pergunta ao professor ou a um **monitor** da turma. Monitores respondem as dúvidas dos colegas.
- Vê os avisos com tipo (atividade, prova, seminário, recado) e as **próximas datas**.

## O que o professor faz
- Aprova cadastros, muda turma, redefine senha e remove alunos.
- Cria atividades (quiz ou resposta escrita), define prazo, bimestre, turma e Sinapses; vê e corrige entregas.
- Dá e tira vistos com + e −, lança notas por avaliação, dá Sinapses e pontos extras.
- Responde perguntas e envia avisos para todos, uma turma ou um aluno.
- Marca alunos como **monitores** e vê todas as conversas.
- **Pede atividades ao Claude**: o site monta o pedido, o professor cola no Claude e traz a resposta de volta para o editor.
- Vê em cada prova **quantas vezes o aluno saiu da tela**, encerra uma prova parada ou libera de novo.
- **Importa notas** de uma planilha Excel (.xlsx) ou .csv.
- Dá **visto para todos**, lança notas numa tabela com média (ou soma) do bimestre, vê o total de pontos extras por bimestre e as **trocas feitas**.
- **Baixa planilhas (.csv)** e **imprime** alunos, vistos, notas e pontos extras.
- Em **Ajustes**: ano letivo, bimestre atual, regra de troca e lista de turmas.

## Como funciona por dentro
- Site estático (HTML, CSS e JavaScript), publicado no GitHub Pages.
- Dados e login no Supabase. O arquivo `supabase/schema.sql` cria tabelas, regras de segurança (RLS) e funções.
- O login usa um "usuário"; por baixo ele vira um e-mail interno (`usuario@alunos.biologando.app`). Nenhum e-mail é enviado.
- A conta com usuário `professor` (definido em `config.login_professor`) vira a conta do professor ao ser criada.

## Notificações no celular
- Web Push direto do Supabase, sem serviço pago: `supabase/functions/push/index.ts` (Edge Function chamada `push`).
- As chaves são criadas pela própria função no primeiro uso e ficam só no banco (`config_privada`).

## Configuração
1. Rode `supabase/schema.sql` no projeto Supabase.
2. Em Authentication → Sign In / Providers → Email, desligue **Confirm email**.
3. Coloque a URL e a chave publicável em `js/config.js`.
