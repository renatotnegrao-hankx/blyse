# Relatório — Fase 2 (MVP: agenda, serviços, profissionais, clientes e agendamento online)

## Telas implementadas

**Painel web**
- **Agenda** — visões Dia (uma coluna por profissional, horários fechados sombreados, bloqueios, linha do "agora"), Semana (por profissional), Mês (quantidade por dia) e Lista (com valor previsto do dia). Clique em um horário vazio abre o agendamento já preenchido.
- **Novo agendamento** — busca de cliente por nome/celular com cadastro rápido, vários serviços no mesmo atendimento, profissional filtrado por quem realiza os serviços, horários livres calculados no servidor, encaixe, repetição (semanal, quinzenal, mensal, até 12 vezes) e observações.
- **Detalhes do atendimento** — confirmar, concluir, cliente faltou (e desfazer), cancelar com motivo (registro preservado), reagendar (data, horário e profissional), editar observações, atalho para WhatsApp.
- **Lista de espera** — inclusão com preferências; "Agendar" abre o agendamento preenchido e marca o item como atendido.
- **Serviços** — categorias, preço, duração, intervalo após o serviço, profissionais habilitados, comissão (%) para a Fase 3, disponível online, ativação/desativação.
- **Profissionais** — horário de trabalho por dia com vários períodos (ex.: manhã e tarde), especialidades, cor na agenda, disponível na agenda/online; folgas, férias e bloqueios de horário.
- **Clientes** — busca por nome ou celular, aniversariantes do mês, sem visita há 60+ dias, cadastro/edição (preferências, observações, etiquetas, aniversário), perfil com visitas, última visita, faltas, próximos atendimentos e histórico.
- **Configurações** — horário de funcionamento da empresa e agendamento online (liga/desliga, antecedência mínima, dias à frente, intervalo entre horários, aviso ao cliente, link para divulgar).
- **Página pública `/agendar/[link-da-empresa]`** — serviço → profissional (ou qualquer um) → dia e horário → nome, celular, e-mail e consentimento → confirmação. Não é marketplace: cada empresa tem só o próprio link.

**App Flutter**
- **Agenda** — faixa de dias, filtro por profissional, atendimentos do dia com cor do profissional; detalhes com confirmar, concluir, faltou e cancelar com motivo.
- **Novo agendamento** — cliente (busca + cadastro rápido), serviços, profissional, data e horários livres.
- **Clientes** — busca, perfil com visitas, preferências, observações e histórico; agendar a partir do cliente.

## Regras de negócio garantidas no servidor
| Regra | Como |
|---|---|
| Agenda considera duração e disponibilidade real (regra 5) | Horário do profissional ∩ funcionamento da empresa, duração somada dos serviços + intervalo após o último |
| Impedir conflitos (regra 6) | Transação com trava por profissional/dia: duas marcações simultâneas no mesmo horário → só uma grava (testado com 10 em paralelo) |
| Cancelamentos preservam o histórico (regra 8) | Cancelar muda a situação, guarda motivo/autor e libera o horário; nada é apagado |
| Profissional só mexe na própria agenda | Permissões `agenda.manage_own` / `agenda.view_own` checadas nas Functions e nas regras |
| Folgas/férias não “escondem” atendimentos | Lançamento é recusado se houver atendimento no período |
| Série recorrente é tudo ou nada | Uma data ocupada impede a série inteira e lista as datas em conflito |
| Agendamento online seguro | Só serviços/profissionais marcados como online; antecedência e janela de dias; máx. 3 agendamentos online em aberto por celular; consentimento obrigatório |
| Dados de clientes na auditoria (LGPD) | O registro guarda só quais campos mudaram, nunca os valores pessoais |

## Testes (GitHub Actions — todos aprovados)
| Conjunto | Resultado |
|---|---|
| Functions — unitários (fuso, grade de horários, horários livres, séries, bloqueios, transições, permissões) | 45/45 |
| Functions — integração no emulador do Firestore (conflitos, concorrência, encaixe, intervalo, folgas/férias, séries, cancelamento, reagendamento, histórico do cliente, disponibilidade) | 13/13 |
| Security Rules no emulador (fases 1 e 2) | 26/26 |
| Painel — unitários + TypeScript + build de produção | 11/11 |
| App — `flutter analyze` sem erros/avisos + testes | 8/8 |

Inspeção visual da grade da agenda e do calendário mensal por captura de tela (dados de exemplo marcados como `[EXEMPLO]`, não publicados).

## Pendências
1. **Projeto Firebase** ainda não criado: nada disto está no ar. Ao publicar, rode `firebase deploy --only firestore,functions` para criar os novos índices.
2. **Lembretes e confirmação automática pelo WhatsApp** — Fase 5 (hoje há atalho para abrir a conversa).
3. **Proteção extra do agendamento público** (Firebase App Check + reCAPTCHA) — recomendada antes de divulgar o link; depende do projeto criado.
4. **Fotos do cliente** (antes/depois) — usa o Storage; entra junto com a configuração do projeto.
5. **Reagendar e encaixe pelo app** — disponíveis no painel; no app, por enquanto, só confirmar/concluir/falta/cancelar.
6. **Configuração inicial guiada no app** (telas 11–23 do escopo) — hoje feita pelo painel web.
7. Fuso: o app considera São Paulo (UTC-3, sem horário de verão desde 2019); o servidor já trata qualquer fuso.

## Próxima fase — Fase 3 (Gestão)
Financeiro: recebimento do atendimento (formas de pagamento, descontos), caixa diário (abertura, fechamento, sangria, suprimento), contas a pagar/receber, comissões por profissional e serviço (usando o percentual já cadastrado), fluxo de caixa, DRE gerencial e relatórios com dados reais.
