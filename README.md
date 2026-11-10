# QG do Clã

App para acompanhar o clã principal e o secundário no Clash of Clans: guerras normais, amistosas e CWL, ranking por jogador
(estrelas, destruição, tempo de ataque, ataques perdidos), composição por CV e evolução das vilas,
com relatórios públicos para mandar no grupo.

```
GitHub Actions (de hora em hora)  →  Supabase (banco)  →  site no Vercel (app + relatórios)
        coletor/coletor.py             supabase/schema.sql          web/
```

Custo: zero, nos planos gratuitos do GitHub, do Supabase e do Vercel.

> Enquanto o `config.js` estiver vazio, o app abre em **modo demonstração**, com dados fictícios.
> Dá para fazer o passo 5 (Vercel) primeiro e já ver o app no ar.

---

## Passo a passo (≈ 30 min)

### 1. Conta de desenvolvedor da Supercell
1. Entre em **developer.clashofclans.com** e crie uma conta (é separada da sua conta do jogo).
2. Confirme o e-mail. **Não precisa criar chave**: o coletor cria e renova sozinho a cada execução.

### 2. Supabase (banco + login)
1. **New project** → região **South America (São Paulo)** → anote a senha do banco.
2. **SQL Editor** → **New query** → cole todo o conteúdo de `supabase/schema.sql` → **Run**.
3. Ainda no SQL Editor, libere você como admin (troque o e-mail):
   ```sql
   insert into members_access (email, is_admin) values ('seu-email@gmail.com', true);
   ```
4. Anote três coisas:
   - **Project URL** e **anon public key** — em *Project Settings → API*.
   - **String de conexão** — botão **Connect** no topo → aba *Connection string* → **Session pooler**
     (é a que funciona no GitHub). Troque `[YOUR-PASSWORD]` pela senha do banco.
5. *(Recomendado)* **Authentication → Emails → Magic Link**: acrescente no texto do e-mail a linha
   `Código: {{ .Token }}`. Assim dá para entrar digitando o código, sem depender de abrir o link
   no mesmo navegador (útil no celular).

### 3. GitHub (coletor)
1. Crie um repositório **privado** (ex.: `qg-do-cla`) e envie todos os arquivos desta pasta
   (inclusive a pasta oculta `.github`).
2. **Settings → Secrets and variables → Actions → New repository secret**, um por um:

   | Nome | Valor |
   |---|---|
   | `CLAN_TAGS` | tags dos clãs separadas por vírgula, **principal primeiro**: `#2PP0JCQ8L,#9QLYV2R0` |
   | `DATABASE_URL` | string do Session pooler do passo 2.4 |
   | `COC_EMAIL` | e-mail da conta de desenvolvedor |
   | `COC_PASSWORD` | senha da conta de desenvolvedor |

3. Aba **Actions** → *Coletor do clã* → **Run workflow** → marque *Forçar coleta completa* → Run.
   Em ~1 minuto deve ficar verde. Depois ele roda sozinho de hora em hora.
4. No jogo, o **registro de guerras dos dois clãs precisa estar público** (configurações do clã).

### 4. Ligar o app ao banco
Edite `web/config.js` no GitHub e preencha:
```js
SUPABASE_URL: "https://xxxx.supabase.co",
SUPABASE_ANON_KEY: "eyJ...",
```
(A anon key é pública por natureza — quem protege os dados são as regras do banco.)

### 5. Vercel (o site)
1. **vercel.com** → entre com o GitHub → **Add New → Project** → escolha o repositório.
2. **Root Directory**: `web` · **Framework Preset**: *Other* · sem build command → **Deploy**.
3. Copie o endereço (ex.: `https://qg-do-cla.vercel.app`) e volte ao Supabase:
   **Authentication → URL Configuration** → *Site URL* = esse endereço; em *Redirect URLs* adicione
   o mesmo endereço.

### 6. Liberar os líderes
Entre no app com seu e-mail → **Acesso** → adicione o e-mail de cada líder. Eles entram com o
próprio e-mail; quem não estiver na lista vê "Acesso pendente".

---

## Como funciona

**Dois clãs**
- O seletor no topo do app alterna entre Principal, Secundário e Ambos.
- Estatísticas ficam presas à tag do jogador: quem troca entre os clãs leva o histórico junto.
- Já rodou o `schema.sql` antes? Rode a versão nova por cima — ela só acrescenta o que falta.

**Coleta (`collector/coletor.py`)**
- De hora em hora: guerra atual (normal ou amistosa), rodadas da CWL e registro de guerras.
- Uma vez por dia (a cada 20 h): todos os jogadores com níveis de heróis, tropas e feitiços, e uma
  foto diária para os gráficos de evolução.
- A API não diz se uma guerra é amistosa. O coletor deduz pelos tempos (amistosa costuma ter
  preparação/batalha diferentes de 23 h/24 h, ou 1 ataque) e confirma depois pelo registro
  de guerras: o que entrou lá é normal, o que não entrou é amistosa.
- Guerras que começam e acabam em menos de 1 hora podem escapar.

**Segurança**
- Só e-mails em `members_access` leem os dados (regras RLS no banco).
- Relatórios públicos são lidos um por vez pelo link; ninguém consegue listar os outros.
- Um relatório guarda os números do momento em que foi gerado. Dá para desativar o link.

**Limites dos planos gratuitos**
- GitHub privado: 2.000 min/mês de Actions — o coletor usa ~750.
- Supabase: o e-mail de login embutido tem limite de poucos envios por hora. Se muita gente for
  entrar no mesmo dia, configure um SMTP próprio em *Authentication → Emails → SMTP*.

## Ferramentas (estilo ClashOS)
Menu **Ferramentas** no app:
- **Análise da conta** (`#/analise`): prontidão para guerra, índice de rush, força, saúde por categoria, próximo salto de poder,
  prioridade de melhorias, tempo para maximizar (F2P / Passe de Ouro / gemas), melhorias e recursos restantes. Ranking de prontidão
  do clã. Qualquer tag de fora do clã pode ser buscada: o coletor busca no jogo na execução seguinte (~2 min).
- **Planejador** de melhorias (salvo por jogador), **Equipamentos** (marcos a cada 3 níveis, onde usar o Minério Estelar) e **Comparar vilas**.
- **Plano de guerra**: alvos Espelho/Hit-Down, contagem regressiva, alvos prioritários, alertas críticos e texto para o WhatsApp;
  **Resumo (debrief)** de cada guerra. Só admins e Líder/Colíder do jogo editam o plano.
- **Liga de Clãs (CWL Intel)**: o coletor guarda o grupo inteiro (8 clãs, todas as rodadas). Classificação, medalhas estimadas,
  chance de promoção (simulação), pontos fracos dos adversários e o desempenho dos nossos por rodada.
- **Guias** (editáveis pelos líderes), **Taverna** (chat do clã), **Feedback** e **Ajustes** (lembrete para atualizar a vila).
- O catálogo (`web/data/catalogo.json`) agora tem custos e minérios: regenere com `python tools/gerar_catalogo.py <clash-of-clans-data>`.

## Problemas comuns
| Sintoma | Causa provável |
|---|---|
| Actions falha com "Falha no login" | e-mail/senha da conta de dev errados nos Secrets |
| "registro de guerras privado" | deixar o registro de guerras público no jogo |
| "10 chaves de outros usos" | apague chaves antigas em developer.clashofclans.com |
| Erro de conexão com o banco | usar a string do **Session pooler** e trocar `[YOUR-PASSWORD]` |
| Link do e-mail volta para página errada | conferir Site URL / Redirect URLs no Supabase |
| App mostra "Modo demonstração" | `config.js` ainda vazio |

## Estrutura
```
.github/workflows/coletor.yml   agendamento de hora em hora
collector/coletor.py            coleta e grava no banco
supabase/schema.sql             tabelas, segurança e função de ranking
web/                            o app (HTML/JS puro, sem build)
```
