# Blyse — um app, um banco de dados

O Blyse segue a mesma metodologia do BarberBill: **um único app Flutter** (`lib/main_unico.dart`) com três perfis —
**Salão** (dona do salão ou do espaço), **Profissional** (cabeleireira, manicure, podóloga, esteticista) e **Cliente** —,
a **mesma versão no computador** (Flutter web em `/app`) e **o mesmo banco** no Firebase (Firestore, São Paulo).

| | |
|---|---|
| Projeto Firebase | `blyse-1eb55` (plano Blaze) |
| App Android | `br.com.blyse.app` (um AAB só para a Google Play) |
| Site + versão para computador | https://www.blyse.com.br/ e https://www.blyse.com.br/app/ (GitHub Pages; o endereço do Firebase redireciona para cá) |
| Repositório | `renatotnegrao-hankx/blyse` (público, como o do BarberBill: as chaves do Firebase não são senhas; quem protege os dados são as regras) |

## O que mudou em relação ao BarberBill
- **Marca e visual**: logotipo Blyse, magenta `#D00072`, rosa `#F34B9B`, vinho `#76003F`, fundo `#F7F7F9`, cinza `#777777`,
  verde para recebimentos/confirmações e vermelho para alertas; fonte Plus Jakarta Sans. Textos de salão de beleza
  (salão, profissional — no feminino —, serviços de cabelo, unhas, podologia e estética) e demonstração de um salão de beleza.
- **Não é marketplace**: a cliente **não busca salões**. Ela abre o salão pelo **link de agendamento** ou **QR code**
  (Menu › Empresa › *Link de agendamento das suas clientes*), ou digitando o código do salão. As regras do banco
  impedem listar todos os salões (só o administrador, a própria dona e a busca de aluguel de espaço).
  Link: `https://www.blyse.com.br/app/?s=<código>` (ou `/s/<código>`).
- **Banco igual ao BarberBill**: as coleções e campos mantêm os nomes originais para seguir a mesma estrutura —
  `barbearias/{id}` = salão, `profissionais`, `agendamentos`, `comandas`, `lancamentos`, `comissoes`, `fechamentos`,
  `pacotes`, `estoque_itens`, `vinculos/{email}`, `admins/{email}` etc. O nome das coleções não aparece para ninguém.
- **Planos** (ajustáveis em `lib/core/planos.dart` e `functions/index.js`):
  Starter R$ 19,90/mês ou R$ 199,90/ano (1 profissional), Pro R$ 39,90 ou R$ 399,90 (3), Premium R$ 59,90 ou R$ 599,90 (10), Premium + WhatsApp IA R$ 79,90 ou R$ 799,90 (10, com o atendente inteligente). Preços de 29/12/2026. IDs na Play Console:
  `blyse_basic_mensal`, `blyse_basic_anual`, `blyse_standard_mensal`, `blyse_standard_anual`, `blyse_premium_mensal`,
  `blyse_premium_anual` (e `blyse_profissional_mensal/anual`).

## Publicação (automática pelo GitHub)
Workflow **Publicar Blyse** (`.github/workflows/publicar.yml`), a cada envio ao `main`:
1. **Android**: baixa a configuração do app `br.com.blyse.app` do Firebase (identidade federada, sem chave guardada),
   gera o **AAB assinado** com a chave de upload e guarda na aba **Releases** e no artefato `Blyse-AAB`.
2. **Web**: gera a versão para computador e publica **site + /app** em **www.blyse.com.br** (GitHub Pages; DNS: CNAME `www` → `renatotnegrao-hankx.github.io`) e as **regras e índices** no Firestore. O endereço antigo do Firebase (blyse-1eb55.web.app) só redireciona para www.blyse.com.br.
3. **Servidor** (Cloud Functions: lembretes, avisos, e-mails, assinaturas, Mercado Pago, WhatsApp): publicado
   quando os segredos existem (passo abaixo); senão o passo avisa e pula.

Também roda **Verificar código** (análise, testes do Pix, testes das regras no emulador, versão web e testes de ponta a ponta).

### Segredos do GitHub (Settings › Secrets and variables › Actions)
- `ANDROID_KEYSTORE_BASE64` — conteúdo do arquivo `ANDROID_KEYSTORE_BASE64.txt` (chave de upload, alias `blyse-upload`)
- `ANDROID_KEYSTORE_PASSWORD` — senha da chave
Sem eles, o AAB sai com chave de teste (a Google Play recusa).

### Servidor — uma vez, no Cloud Shell (console.cloud.google.com, projeto blyse-1eb55)
```
curl -sL https://raw.githubusercontent.com/renatotnegrao-hankx/blyse/main/tool/servidor/preparar.sh | bash
```
Liga as APIs, cria os segredos (serviços externos ficam **"-" = não configurado**), dá permissão ao GitHub,
liga o login anônimo (botão *Ver demonstração*) e cadastra o administrador em `admins/{e-mail}` (painel do administrador).
Depois, rode de novo **Actions › Publicar Blyse › Run workflow**.

## Pendente (depende de contas/credenciais externas — nada disso está "pronto")
- **Login com Google**: ligar o provedor Google no console do Firebase (Authentication › Sign-in method) e rodar
  `tool/auth/configurar_login.sh` (cadastra as impressões digitais da chave de upload; depois de publicar,
  acrescente as da chave de assinatura da Google Play).
- **Google Play**: criar o app `br.com.blyse.app` na Play Console, enviar o AAB, criar as assinaturas com os IDs acima
  e configurar as notificações em tempo real (tópico Pub/Sub `play-billing`).
- **E-mails para clientes**: `tool/email/configurar.sh` (SMTP).
- **Mercado Pago** (pagamento antecipado): `tool/mercadopago/configurar.sh` com o app Blyse no Mercado Pago.
- **WhatsApp + atendente com IA**: app **Blyse** criado na Meta (ID 1511696191069981, empresa Kidsbill Tecnologia Ltda,
  verificada) e configuração do cadastro incorporado "Blyse WhatsApp" (ID 1068608529586799, token sem validade) já no código.
  Falta: rodar `tool/whatsapp/configurar.sh` no Cloud Shell (chave secreta do app da Meta + chave da IA da Anthropic),
  colar o webhook que ele mostra em Meta › WhatsApp › Configuração (campos `messages`,
  `smb_message_echoes`, `smb_app_state_sync`, `history` e `account_update`) e pedir a análise do app
  (permissões whatsapp_business_management e whatsapp_business_messaging) para conectar números de outros salões
  e números que já estão no app WhatsApp Business (coexistência; sem isso a Meta mostra o erro 3441107).

## Orçamento Inteligente + Simulador Visual de Cabelo

Menu **Orçamento inteligente** (salão) — abas: Orçamentos (indicadores, filtros, aprovar/recusar, nova versão,
converter em agendamento), Serviços e preços (categoria, foto, tipo de cobrança, tabela por características editável
em grade, adicionais, compatíveis/incompatíveis, avaliação, on-line, agendável), Simulador visual, Adicionais,
Modelos, Configurações e Histórico de preços. Só o salão responde os orçamentos.

Cliente: botão **FAÇA SEU ORÇAMENTO** no início do salão (aparece só depois que o salão ativa em Configurações) →
profissional/modelo → serviços → simulador → histórico químico → fotos → resultado desejado → revisão → cálculo.
Resultado: fechado × estimado, agendar (na agenda de sempre; avaliação quando precisa), PDF e WhatsApp.

- **Preço calculado só no servidor** (`functions/orcamento_motor.js`, callables `orc*`): o app nunca envia valores e as
  regras do banco não deixam ninguém gravar orçamento pelo app. Regra mais específica vence; empate com valores
  diferentes ou combinação sem regra = "precisa de avaliação" (nunca escolhe em silêncio).
- Cada orçamento guarda o retrato dos valores; nova versão preserva a anterior; vencido pede reconfirmação.
- Toda alteração de preço de serviço/adicional fica em `orc_historico` (anterior, novo, data, responsável, motivo).
- Fotos da cliente ficam em `orcamentos/{id}/fotos` e só ela e a equipe do salão leem.
- **Nada de preço no código**: serviços, adicionais e modelos sugeridos entram desativados e sem valor.
- As imagens iniciais do simulador são **fotos de modelos geradas com IA** (`assets/orc`, recortadas da folha-catálogo por `tool/fotos/recortar.py`); a foto das boas-vindas fica em `assets/entrada/boas_vindas.jpg`;
  a profissional troca por fotos reais no painel.
- Testes: `node --test functions/test/*.test.js` (motor) e `tool/regras/teste.mjs` (regras) — rodam no CI.
- Limite conhecido: o pagamento antecipado pelo app (Mercado Pago, ainda não configurado) cobra o preço do serviço
  principal, não o total do orçamento.

## Perfis
A tela de entrada tem **Cliente** e **Profissional & Salão**. No cadastro, quem entra por Profissional & Salão
escolhe **Tenho um salão** ou **Sou profissional**. O perfil escolhido fica salvo na conta (`users/{uid}.perfil`)
e **todo login abre direto nele**; o botão *Trocar perfil* continua disponível para ver outra área com o mesmo e-mail.

## Primeiro uso
- Abra o app (ou https://www.blyse.com.br/app/) › **Salão** › *Criar conta* › nome do salão → 30 dias grátis.
- Menu › **Empresa**: logo, dados, cores e o **link de agendamento** (mande para as clientes).
- Menu › **Equipe e comissões** (profissionais, % e e-mail de acesso), **Horário de trabalho**, **Serviços e pacotes**, **Estoque**.
- A profissional instala o Blyse, escolhe **Profissional** e cria a conta com o e-mail cadastrado pelo salão.
- A cliente abre o link do salão, cria a conta e agenda.

## Modo demonstração
Na entrada do perfil Salão: **Ver demonstração (dados de exemplo)** cria um salão fictício *Espaço Lumière (demonstração)*,
com profissionais, serviços, pacotes, estoque, clientes, agenda e 30 dias de histórico — tudo marcado como exemplo,
separado dos salões reais e com validade curta.

## Versão anterior
O Blyse feito antes em Next.js + Flutter (fases 1 a 3) continua no histórico do Git: commit `7530622` (`git checkout 7530622`).
