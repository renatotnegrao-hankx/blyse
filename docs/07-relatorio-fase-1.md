# Relatório — Fase 1 (Fundação) · versão Firebase

## Telas implementadas

**Painel web (Next.js + Firebase)** — build de produção aprovado
- Acesso: Entrar, Criar conta (com aceite de termos registrado no servidor), Verificar e-mail (reenviar / "já confirmei"), Recuperar senha (nova senha pela página do Firebase), Sair.
- Empresas: Selecionar empresa (tempo real), Cadastrar negócio, Aceitar convite.
- Painel: menu lateral com as 20 áreas (filtradas por permissão; futuras marcadas "Fase N"), navegação inferior no celular, Início com implantação em tempo real, Unidades (criar, editar, desativar com confirmação), Usuários e permissões (convite por link de uso único, cancelar convite), Gerenciar acesso por pessoa (perfil, "atende na agenda", cada permissão, suspender/reativar), Configurações, Registro de alterações.
- Referência do Design System em `/design-system`.

**App Flutter (FlutterFire)** — análise e testes aprovados no GitHub Actions; ainda não executado em aparelho
- Splash, Apresentação, Login, Criar conta + termos, Verificar e-mail, Recuperar senha, Seleção de empresa (tempo real), Cadastrar negócio, Aceitar convite, abas Início · Agenda · Clientes · Mais.

## Funcionalidades concluídas
- Firestore multiempresa: todo dado sob `companies/{id}`, acessível só com vínculo ativo (Security Rules).
- Cloud Functions na região São Paulo: criar/editar empresa (slug único), convites (token só em hash, 7 dias, uso único, preso ao e-mail confirmado), alterar vínculo, ajustar permissões, concluir cadastro (LGPD).
- 5 perfis + 30 permissões + ajustes individuais, com bloqueio de escalonamento e de "empresa sem proprietário".
- Mesma pessoa em várias empresas com perfis diferentes, cadastro único.
- Auditoria automática por gatilhos, sem escrita possível pelo cliente.
- Storage com pastas isoladas por empresa e por pessoa.
- Design System único (tokens → CSS e Dart), contraste AA.

## Testes realizados
| Teste | Resultado |
|---|---|
| Cloud Functions — regras de negócio (`domain.test.ts`, Vitest) | 30/30 passaram |
| Cloud Functions — compilação TypeScript e carga do módulo (16 funções exportadas) | ok |
| Painel — unitários (validação, menu por permissão, mensagens de erro) | 11/11 passaram |
| Painel — TypeScript estrito + `next build` + abertura das telas sem erros de execução | ok |
| Security Rules — 17 testes no emulador do Firestore (GitHub Actions) | 17/17 passaram |
| Flutter — `flutter analyze` + `flutter test` (GitHub Actions) | sem erros; 5/5 testes passaram |

## Pendências
1. **Criar o projeto Firebase** (passo a passo em `docs/06-implantacao.md`), ativar o plano Blaze e publicar regras, índices e Functions.
2. A verificação automática (GitHub Actions) roda todos os testes a cada envio para o repositório.
3. **Flutter:** `flutter create` (pastas android/ios), `flutterfire configure` e teste em aparelho. O analisador indica migrar de `package:flutter/material.dart` para `material_ui` (aviso informativo das versões novas do Flutter).
4. **Fluxos ponta a ponta** (cadastro → confirmação → empresa → convite) só podem ser testados com o projeto Firebase ativo ou com os emuladores.
5. **Textos jurídicos** de Termos e Privacidade pendentes de advogado(a).
6. **Envio automático de convites** (hoje o link é copiado e enviado manualmente) — Fase 5 (WhatsApp) ou e-mail transacional.
7. LGPD completa (exportação/exclusão de dados, retenção, backups agendados do Firestore) — Fase 6.

## Próxima fase — Fase 2 (MVP)
Serviços, profissionais (horários, folgas, férias), clientes, agenda completa com **conflito de horário bloqueado em transação na Cloud Function**, e agendamento online público pelo `slug`.
