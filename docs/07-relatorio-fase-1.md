# Relatório — Fase 1 (Fundação)

## Telas implementadas

**Painel web (Next.js)** — build de produção aprovado
- Acesso: Entrar, Criar conta (com aceite de termos), Verificar e-mail (reenviar), Recuperar senha, Nova senha, retorno de link por e-mail, Sair.
- Empresas: Selecionar empresa, Cadastrar negócio (estabelecimento/autônomo, link de agendamento, especialidades, WhatsApp, CPF/CNPJ com validação), Aceitar convite.
- Painel: menu lateral com as 20 áreas (filtradas por permissão; futuras marcadas "Fase N"), navegação inferior no celular, Início (implantação com status real), Unidades (criar, editar, desativar com confirmação), Usuários e permissões (convidar com link de uso único, cancelar convite, ver equipe), Gerenciar acesso por pessoa (perfil, "atende na agenda", ajuste de cada permissão, suspender/reativar), Configurações (dados da empresa), Registro de alterações (paginado).
- Referência do Design System em `/design-system`.

**App Flutter** — código escrito, **não compilado neste ambiente**
- Splash, Apresentação, Login, Criar conta + termos, Verificar e-mail, Recuperar senha, Nova senha (deep link), Seleção de empresa/perfil, Cadastrar negócio, Aceitar convite, estrutura principal com abas Início · Agenda · Clientes · Mais.

## Funcionalidades concluídas
- Banco multiempresa com RLS em todas as tabelas; escrita sensível só por RPC validada no servidor.
- Pessoa única trabalhando em várias empresas, com perfis diferentes em cada uma.
- 5 perfis + 30 permissões + ajustes individuais, com proteção contra escalonamento.
- Convites por link (token só em hash, 7 dias, uso único, preso ao e-mail).
- Auditoria automática e imutável; aceite de termos registrado (LGPD).
- Storage com pastas isoladas por empresa e por usuário (aplica-se no Supabase).
- Design System único (tokens → CSS e Dart), fonte embarcada, contraste AA.
- Cabeçalhos de segurança no painel (HSTS, X-Frame-Options, etc.), redirecionamento seguro pós-login.

## Testes realizados
| Teste | Resultado |
|---|---|
| Banco: 54 cenários de isolamento, permissões, convites, auditoria (`supabase/tests`) | 54/54 passaram (PostgreSQL 16 local) |
| Web: unitários de validação, menu por permissão e mensagens de erro (Vitest) | 10/10 passaram |
| Web: TypeScript estrito + `next build` | sem erros |
| Web: inspeção visual (login desktop/celular, Design System, menu) | conferido por captura de tela |
| Flutter: `test/validation_test.dart` | **não executado** (SDK indisponível aqui) |

## Pendências
1. **Projeto Supabase:** criação bloqueada pelo limite de 2 projetos gratuitos — decisão sua (pausar um projeto ou fazer upgrade). Depois disso: aplicar migrações, configurar Auth/SMTP e rodar os advisors.
2. **Repositório GitHub:** a integração não pode criar repositórios. Crie `blyse` (privado) e suba o pacote, ou me dê acesso a ele.
3. **Flutter:** rodar `flutter create` (pastas android/ios), `flutter analyze` e `flutter test` numa máquina com o SDK; corrigir o que o analisador apontar. Configurar o deep link.
4. **Fluxos ponta a ponta** (cadastro → confirmação → empresa → convite) só podem ser testados com o projeto Supabase ativo.
5. **Textos jurídicos:** Termos de Uso e Política de Privacidade estão marcados como pendentes de redação por advogado(a).
6. **Envio de convite por e-mail/WhatsApp:** hoje o painel gera o link para a pessoa copiar e enviar; envio automático entra com WhatsApp (Fase 5) ou SMTP transacional.
7. LGPD completa (exportação/exclusão de dados, política de retenção, backups agendados) — planejada para a Fase 6.

## Próxima fase — Fase 2 (MVP)
Serviços (categorias, preço, duração, intervalo, profissionais habilitados), Profissionais (especialidades, horários, folgas, férias), Clientes (cadastro, histórico, preferências), Agenda (dia/semana/mês, por profissional e consolidada, novo/editar/reagendar/cancelar com histórico, bloqueios, encaixes, lista de espera, recorrência) com **conflito de horário impedido no banco**, e Agendamento online público por `slug`.
