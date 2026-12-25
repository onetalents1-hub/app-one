# APP ONE — ONE Talents Agency

Sistema interno de gestão, versão 0.8.0 (Atendimento unificado).

## Implantação
- Site estático: GitHub Pages, branch `main`, pasta raiz.
- Backend: projeto Supabase APP-ONE-TALENTS. Somente a chave publicável é utilizada no navegador.
- Login: nome de usuário normalizado, associado ao identificador técnico `usuario@app-one.invalid` no Supabase Auth. Não há cadastro público no APP. Novos cadastros públicos devem permanecer desativados no painel Auth; contas são provisionadas apenas por administradores na Gestão APP.
- Para vincular uma conta Auth ao APP, o administrador cria o usuário e os vínculos ativos com perfil e unidade no banco. A entrada exige os três componentes: autenticação, usuário ativo e permissões válidas.
- A senha é gerenciada pelo Supabase Auth, nunca armazenada nas tabelas do aplicativo. Para redefinição, procure o administrador.
- O dashboard usa RLS e contagens autorizadas. As etapas operacionais futuras, contratos e taxas de conversão serão implementadas separadamente.
- A PWA armazena somente arquivos públicos da interface no cache do service worker. Os imports e arquivos de entrada têm a versão da publicação na URL; ao publicar, atualize as versões no HTML, módulos, service worker e testes. Login e dados exigem internet.

## Desenvolvimento
Sirva a raiz em HTTP local para testar a interface e HTTPS para usar a PWA. Não inclua credenciais administrativas ou dados pessoais neste repositório público.

Teste de autenticação isolado (respostas simuladas): `node tests/auth.test.mjs`. O login real deve ser validado no site publicado com uma conta autorizada.


## Módulo de captação
- Nova captação: formulário com cálculo de idade, local ativo, dados do responsável de menor, sem registro obrigatório de autorização formal na abordagem inicial. O registro usa a operação atômica `registrar_captacao`; duplicidade exata não cria pessoa nova e reabordagens preservam o histórico.
- Telefones de captação e edição usam máscara brasileira com DDD, 8 ou 9 dígitos, e são gravados apenas com números. Listagens exibem o formato padronizado, preservando links para WhatsApp.
- Minhas captações: busca, período, local, status, tipo, paginação, indicadores e contato pelo WhatsApp. `minhas_captacoes` e `resumo_minhas_captacoes` aplicam o escopo do usuário no servidor. O último local permanece selecionado enquanto a sessão está aberta.
- Lista diária de WhatsApp em Minhas captações: consulta própria por data, prévia no padrão Nome/Idade/Telefone/Responsável/Local/Obs, reabordagens identificadas nas observações, contatos indisponíveis omitidos; compartilhamento manual sem API (cópia integral de listas longas).
- Administração: cadastro, edição e inativação de locais. Equipe interna: carteira e correções permitidas pelo banco. Mudanças operacionais de status são feitas pelo módulo de agendamentos. Solicitações de correção possuem histórico próprio.
- A captação não cria registros de consentimento nem presume autorização de uso de imagem. A formalização de uso de imagem/divulgação fica para a contratação. Antes de usar dados reais, a agência deve validar a base legal, o aviso de privacidade, o atendimento de direitos e os prazos de retenção, com atenção especial ao melhor interesse de menores. Contatos inativos ou com restrições já registradas permanecem indisponíveis.
- Unificação de cadastros similares, correção de nascimento e ajuste integrado dos dados de responsáveis legais não são automáticos nesta versão. Agendamentos têm módulo próprio; a captação acompanha o status. Ficha presencial e contratos serão implementados nas próximas etapas.
- Testes locais: `node tests/auth.test.mjs` e `node tests/captacao.test.mjs` e `node tests/captacao-flow.test.mjs` (DOM e API simuladas), além de `node tests/sw.test.mjs` (cache e revalidação). A validação ponta a ponta no ambiente publicado deverá ser feita com contas autorizadas e cadastros fictícios.


## Agendamentos e recuperação (etapa 05)
- Central de contatos: fila compacta paginada (30 por página), indicadores clicáveis de primeiro contato, retornos, contatos em andamento e visitas agendadas. Pesquisa por nome/telefone e filtros de status, unidade, local, captador, responsável e período. A ficha operacional abre ao lado em tela larga; em janela estreita, a lista e o atendimento alternam, com navegação anterior/próximo. As reabordagens de captação apontam para o cadastro original.
- WhatsApp manual: acesso direto ao contato autorizado com convite, confirmação ou recuperação; a mensagem é editável, com cópia de número e mensagem. O botão abre o WhatsApp separadamente em uma nova aba, com a mensagem preparada, usando o link de contato (sem iframe nem API). A pessoa operadora envia a mensagem e registra o resultado separadamente; o sistema não lê as conversas nem envia mensagens automaticamente. Menores: contato somente pelo telefone vinculado ao responsável legal. O resultado e o próximo retorno são registrados separadamente.
- Agenda diária, semanal e mensal. Capacidade simultânea validada no banco com trava por unidade, horários alinhados à configuração e verificação de bloqueios. Agendador e profissional de recepção/atendimento podem ser diferentes. Reagendamentos preservam o registro anterior.
- Agenda inicial configurada provisoriamente para segunda a sexta, 09h às 18h, 30 minutos e uma vaga simultânea. Administrador deve ajustar dias, duração e capacidade reais; alterações/bloqueios não cancelam visitas existentes. Motivos administrativos personalizáveis.
- Recusa/desistência/ausência exige motivo e justificativa; vai à fila de recuperação técnica. Permissão agendamentos.recuperar atribuída inicialmente a gestor e administrador, com análise obrigatoriamente por outro usuário. Supervisor assume um caso, agenda, devolve, programa retorno ou encerra. O telefone inválido é devolvido à revisão e o mesmo número fica indisponível até correção.
- Solicitação explícita de não contato fica registrada em consentimentos de comunicações (recusado), encerra o caso e remove o acesso de WhatsApp/abordagem; não encaminhar para recuperação. O cadastro não é apagado por esse ato. Permissões e unidades são verificadas no servidor.
- Comparecimento encaminha para a recepção/ficha (módulo 06). O check-in exige a permissão efetiva de edição da recepção.
- Histórico de contatos e ações atômicas com usuário, horário, justificativa, encaminhamento e visitas anteriores. Ações são registradas em agenda_eventos; consultas respeitam RLS.
- Banco: aplicar db/05-agendamentos.sql e db/05-agendamentos-ajustes.sql na ordem apenas em ambientes com o banco da etapa 04 e sem as migrações equivalentes. Em produção ambas já foram aplicadas. db/05-teste-transacional.sql valida capacidade, reagendamento, recuperação por outro usuário e bloqueio de contatos com dados sintéticos e rollback; não deixa cadastros.
- Testes: node tests/agendamentos.test.mjs e node tests/agendamentos-flow.test.mjs, além dos testes anteriores. Validação de navegador com conta autorizada no GitHub Pages permanece necessária.

## Gestão APP (etapa 12)
- Cadastro e edição de funcionários, com login técnico imutável, senha inicial, cargo, contato, data de início, superior, unidades, múltiplos perfis, foto opcional e observações. O próprio administrador não pode alterar seu acesso, e alterações de contas são atômicas. Desativação preserva registros; as políticas existentes exigem usuário ativo.
- Criação e redefinição de senha são feitas pela Edge Function `one-usuarios`, validando a identidade e a permissão de administrador. O navegador usa somente a chave publicável. Não é possível consultar a senha atual. Senha com no mínimo seis caracteres; números ou letras, sem composição obrigatória. Entregue a senha temporária por canal privado. Criação e redefinição marcam a conta para troca obrigatória; a tela de primeiro acesso exige senha atual, senha diferente e confirmação. O banco bloqueia permissões operacionais enquanto a troca não for concluída. Depois da troca, o usuário entra com sua senha pessoal.
- Perfis Supervisor e Administrativo adicionados aos anteriores; as permissões são a união dos perfis ativos atribuídos. Mantêm-se as restrições de perfil e unidade já existentes. A versão 0.4.1 acrescenta ajustes individuais, personalização de escopo e atribuição automática ao superior.
- Configurações: consulta do fuso e acesso ao controle de agenda existente. Histórico: consulta das atividades autorizadas com usuário, data e operação. Alterações de cadastro são auditadas pelos gatilhos já existentes; redefinição de senha registra somente o evento, não o segredo.
- Banco: `db/12-gestao.sql`. Edge Function: `supabase/functions/one-usuarios/index.ts` (verificação explícita de identidade e autorização no código; configuração de deploy verify_jwt=false). Deploy da função antes de publicar a interface. Os cadastros públicos de Auth devem permanecer desativados.
- Testes: `node tests/gestao.test.mjs` e toda a suíte anterior. O teste de login e cadastro real com conta autorizada ainda deve ser executado no site publicado.

### Gestão APP — acessos individuais
- A herança dos perfis é mantida. Permitir/Negar substitui ações operacionais individuais, sem ampliar as unidades ou os requisitos do perfil. Administradores não têm restrições individuais.
- Escopo: padrão dos perfis, próprios, equipe subordinada e todos nas unidades autorizadas. Aplica-se às captações, pessoas vinculadas e agendamentos/recuperações. Captadores externos permanecem restritos a suas próprias captações.
- Novas recuperações são destinadas ao superior cadastrado, quando elegível. Sem superior elegível, permanecem na fila de supervisão. A atribuição não equivale à aceitação: o supervisor deve assumir antes de reabordar.
- As migrações incrementais e testes de autorização são mantidos no ambiente privado de gestão do banco; não são publicados no repositório público.

**Homologação:** a migração foi validada em PostgreSQL 17.5 descartável (PGlite), com estrutura e regras de referência e dados sintéticos, sem criar outro projeto Supabase. Testes SQL anteriores e novos passaram, inclusive comparação dos dez perfis padrão, escopos, permissões explícitas, restrições de captador externo e recuperação. Testes JS também passaram. A verificação do login e da interface em conta real permanece uma etapa de aceite após a publicação.


## Etapa 06 — Recepção e ficha de avaliação

- Recepção da agenda, chegada sem agendamento com reutilização de identidade, fila, ficha e encaminhamento.
- Ficha pública em `ficha.html#TOKEN` (token aleatório, hash no banco, validade de 2 horas, uso único). Não usa sessão do funcionário.
- A recepção confere a ficha e o responsável de menores; o avaliador atribuído inicia, registra medidas e conclui. Fechamento sinaliza encaminhamento ao contrato (sem criar contrato). O retorno é registrado com data para continuidade comercial.
- Importar `db/06-recepcao.sql` antes de publicar os arquivos.


## Etapa 07 — Atendimento, negociação e fechamento

- Menu Operação → Atendimento e negociação. Recepção encaminha o candidato liberado para o consultor designado; a ficha, anotações e histórico de contatos são reutilizados.
- Catálogo em Gestão APP → Catálogo de serviços: usa os serviços existentes, categoria, descrição, valor de referência opcional e ativação/inativação. Sem exclusão.
- Proposta livre com itens de catálogo ou personalizados, quantidade, preço livre, desconto, entrada, parcelas, forma de pagamento e observações. O banco recalcula os totais e preserva as versões (substituída/recusada/aceita). Fechamento exige proposta vigente; para menores, confirmação do responsável.
- Acompanhamento com justificativa e data futura. Perdas são encaminhadas a outro profissional de supervisão (superior elegível ou fila); a recuperação requer assumir o caso. Solicitações de não contato interrompem abordagens. O fechamento indica continuidade para contratos, sem emitir contrato ou lançar pagamento.
- Permissões: consultor de atendimento, gestor e administrador podem atender; supervisor, gestor e administrador podem recuperar; somente administração gerencia catálogo. Escopo da unidade e atribuição são verificados no servidor. Indicadores consideram o início do atendimento no período; pendências continuam visíveis.
- O banco usa tabelas privadas com RLS e RPCs autorizadas, sem dados de candidatos no repositório público. Migração incremental e teste SQL transacional são mantidos na gestão privada (migração aplicada no projeto APP-ONE-TALENTS).
- Testes: `node tests/negociacao-flow.test.mjs` e suíte existente. Teste no banco com registros sintéticos e rollback validou fila, permissões, revisões, cálculo de preço, transferência e fechamento. Valide a interface com uma conta autorizada após a publicação.

## Correção administrativa de captação (v0.5.1)
- Na Carteira da equipe, somente o administrador com autorização de edição pode consultar e confirmar a exclusão permanente. A prévia mostra contatos, agendamentos, reabordagens e os demais registros da cadeia. A confirmação é revalidada no banco e a operação é atômica.
- A captação original exclui suas reabordagens e dependências operacionais; excluir uma reabordagem isolada preserva a original. O cadastro pessoal e responsáveis sem outros vínculos são removidos quando não há processo independente. Fechamentos, propostas aceitas, talentos, documentos e autorizações/restrições são protegidos. Somente o registro administrativo mínimo da exclusão é preservado.
- Migração: `db/04-excluir-captacao.sql`; teste transacional fictício com rollback: `db/04-teste-excluir-captacao.sql`.

## 04.1 — Captação no celular (v0.6.0)
Em telas pequenas, o perfil exclusivamente captador entra em Nova captação. Administrador/gestor com acesso à captação escolhe Captação ou Sistema completo; computador mantém o fluxo anterior. O menu inferior tem Nova captação, Minhas captações, WhatsApp e Meus resultados. O formulário existente mantém o local após salvar. As estatísticas são atribuídas à data da primeira captação, e reabordagens não duplicam o resultado comercial. O fechamento da negociação é separado do contrato formal (módulo em desenvolvimento).

O WhatsApp é temporário: o atalho prepara captações do dia ainda sem solicitação de encaminhamento, abre o WhatsApp sem prévia e registra a solicitação (não o envio confirmado). Listas muito extensas são divididas em lotes por limite de URL; basta tocar novamente. Reenvio individual continua disponível. A migração `db/04.1-captacao-mobile.sql` deve estar aplicada antes da publicação. Teste transacional: `db/04.1-teste-mobile.sql`.

### 04.1 — Meus Resultados simplificado (v0.6.2)
A tela mobile mostra apenas pessoas captadas, agendadas, compareceram, fechamentos e a situação dos contatos (ainda não contatadas, aguardando resposta, já responderam). Contratos formalizados são distintos dos fechamentos comerciais. Sem bonificações ou regras financeiras. O banco, a carteira individual, o WhatsApp e os demais módulos permanecem inalterados.


## 04 — Captação desktop (v0.6.3)
- Captador: Nova captação, Minhas captações e Meus resultados, mesmos indicadores do celular; consulta de histórico somente dos registros autorizados e WhatsApp temporário direto, sem prévia.
- Gestão: Visão geral com filtros, desempenho por captador e local, indicadores com abertura da carteira filtrada; carteira tabular, busca nome/telefone, situação, tipo, tempo de espera e ações protegidas. Reabordagens não duplicam os indicadores. Solicitações com filtro e contadores.
- Cadastro de locais e operação mobile preservados. A migração read-only `db/04.2-captacao-desktop.sql` respeita a permissão de captação e escopo de unidades; histórico expõe somente eventos operacionais e motivos padronizados (não notas internas). Testes transacionais: `db/04.2-teste-desktop.sql`.


### Fluxo de trabalho v0.7.0
- Seis filas exclusivas, com Novas captações como padrão: novas, aguardando retorno, retornos programados, agendados, recuperação, arquivadas. Filtros abaixo da lista.
- A seleção de nova captação cria uma reserva de 10 minutos; o primeiro contato é registrado com um clique no canal e atribui a oportunidade ao funcionário. WhatsApp manual e conta corporativa compartilhada, sem acesso automático às mensagens.
- Aguardando retorno e retornos programados têm escopo por responsável; a gestão autorizada da unidade vê todas e pode transferir a carteira. Recusas ficam visíveis para a equipe, porém apenas o supervisor designado/elegível pode assumir e resolver. Quem encaminhou não assume a própria recuperação.
- Devolução exige orientação, data/hora futura e responsável; arquivamento mantém histórico. Reativação exclusiva da gestão respeita bloqueios, não constitui autorização para campanhas.
- Banco: aplicar `db/05-central-carteiras.sql` antes de disponibilizar a interface. `db/05-teste-carteiras.sql` é teste transacional a executar entre BEGIN/ROLLBACK, não cria usuários ou contatos permanentes.

### Ajustes v0.7.1
- O seletor de unidade operacional e atualização ficam no cabeçalho do Dashboard, Agendamentos/Agenda, Recepção e Atendimento/Negociação; campos cadastrais permanecem no formulário.
- Agendados: apenas visitas com status agendado (sem confirmação). Presenças confirmadas: visitas com status confirmado, com registro de chegada disponível na fila e nas permissões de recepção. Recepção não registra chegada de visita marcada antes da confirmação; chegadas avulsas e fichas de quem já compareceu permanecem.
- Perfis com permissão de recuperação podem assumir/resolver os próprios casos, inclusive se inicialmente encaminhados ao superior. A designação e as permissões dos demais funcionários continuam valendo.
- Banco: aplicar `db/05-confirmacoes-supervisao.sql` antes de publicar. Teste transacional em `db/05-teste-confirmacoes-supervisao.sql`.

### Ajuste v0.7.2
- Comparecimentos: fila de consulta após Presenças confirmadas, baseada no registro de chegada do agendamento, inclusive após a recepção/negociação. Exibe o horário efetivo de chegada e histórico, sem ações de contato ou alteração. Nenhuma migração adicional é necessária.

### Ajuste v0.7.3
- Cores da fila de atendimento em quatro pares: cinza para novas/aguardando, amarelo para retornos/agendados, verde para confirmadas/comparecimentos e vermelho para recuperação/arquivadas. Sem alteração de regras ou banco de dados.

### Atendimento unificado v0.8.0
- A chegada de Agendamentos entra na fila Aguardando atendimento, sem duplicação de presença. Ficha digital ou preenchimento interno, validação, atendimento pelo profissional elegível, negociação, retorno, recuperação e fechamento na mesma tela.
- Cinco filas, filtros no final, unidade no cabeçalho. Medidas opcionais também após fechamento. O contrato continua separado. Os históricos anteriores são preservados.
