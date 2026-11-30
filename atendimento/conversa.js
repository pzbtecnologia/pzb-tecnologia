'use strict';

const emHomologacao = false;
const cliente = criarClienteMotorIA(emHomologacao ? criarTransporteHttpMotorIA('/api/atendimento') : undefined);
const formulario = document.getElementById('chat-form');
const campo = document.getElementById('message');
const lista = document.getElementById('messages');
const statusConversa = document.getElementById('chat-status');
const controles = document.getElementById('chat-controls');
const enviar = formulario.querySelector('[type="submit"]');
const encerrar = document.getElementById('end-chat');
const iniciar = document.getElementById('new-chat');

let sequencia = 0;
let sessao;
let pendente;
let tentativa;

function estado(valor, aviso) {
  formulario.dataset.estado = valor;
  enviar.disabled = valor === 'enviando' || valor === 'encerrada';
  encerrar.disabled = valor === 'encerrada';
  campo.readOnly = valor === 'encerrada';
  iniciar.hidden = valor !== 'encerrada';
  statusConversa.textContent = aviso;
}

function registrar(autor, texto) {
  const item = document.createElement('li');
  const nome = document.createElement('strong');
  nome.textContent = autor + ': ';
  item.append(nome, texto);
  lista.append(item);
  if (lista.children.length > 50) lista.firstElementChild.remove();
  lista.parentElement.scrollTop = lista.parentElement.scrollHeight;
}

function novaSessao(aviso, focar = true) {
  pendente?.abort();
  pendente = undefined;
  tentativa = undefined;
  sessao = { id: globalThis.crypto?.randomUUID?.() ?? 'local-' + Date.now() + '-' + ++sequencia, mensagem: 0 };
  lista.replaceChildren();
  formulario.reset();
  campo.setCustomValidity('');
  estado(cliente.conectado ? 'pronta' : 'local', aviso);
  if (focar) campo.focus();
}

campo.addEventListener('input', () => campo.setCustomValidity(''));

formulario.addEventListener('submit', async event => {
  event.preventDefault();
  if (pendente || formulario.dataset.estado === 'encerrada') return;
  const mensagem = campo.value.trim();
  if (!mensagem || mensagem.length > campo.maxLength) {
    campo.setCustomValidity('Digite uma mensagem de até 600 caracteres.');
    campo.reportValidity();
    return;
  }

  const operacao = new AbortController();
  pendente = operacao;
  if (tentativa?.texto !== mensagem) {
    tentativa = { texto: mensagem, id: String(++sessao.mensagem) };
    registrar(cliente.conectado ? 'Você' : 'Você (rascunho local)', mensagem);
  }
  const requisicaoId = tentativa.id;
  campo.value = '';
  estado('enviando', cliente.conectado ? 'Enviando mensagem…' : '');
  try {
    const resposta = await cliente.executar({ acao: 'mensagem', sessaoId: sessao.id, requisicaoId, texto: mensagem }, operacao.signal);
    if (pendente !== operacao) return;
    if (resposta.estado === 'respondido') {
      tentativa = undefined;
      registrar('Pzb Motor IA', resposta.texto);
      estado(resposta.sessaoEncerrada ? 'encerrada' : 'pronta', 'Resposta recebida do Motor IA V0.3.');
      if (resposta.sessaoEncerrada) iniciar.focus();
    } else if (resposta.estado === 'indisponivel') {
      if (!campo.value) campo.value = mensagem;
      estado('indisponivel', 'O atendimento está indisponível. Use o canal comercial ou tente novamente.');
    } else {
      tentativa = undefined;
      estado('local', 'Rascunho adicionado localmente. Nenhum envio foi realizado.');
    }
  } catch (error) {
    if (pendente === operacao) {
      if (!campo.value) campo.value = mensagem;
      estado(error.name === 'TimeoutError' ? 'indisponivel' : 'erro', 'Não foi possível concluir o envio. Use o canal comercial ou tente novamente.');
    }
  } finally {
    if (pendente === operacao) pendente = undefined;
  }
});

encerrar.addEventListener('click', async () => {
  pendente?.abort();
  pendente = undefined;
  tentativa = undefined;
  campo.value = '';
  campo.setCustomValidity('');
  estado('encerrada', cliente.conectado ? 'Conversa encerrada nesta página.' : 'Sessão local encerrada.');
  iniciar.focus();
  if (!cliente.conectado) return;
  const operacao = new AbortController();
  pendente = operacao;
  try {
    const resposta = await cliente.executar({ acao: 'encerrar', sessaoId: sessao.id, requisicaoId: String(++sessao.mensagem) }, operacao.signal);
    if (pendente === operacao && resposta.estado !== 'encerrado') statusConversa.textContent = 'Sessão local encerrada. O servidor não confirmou o encerramento.';
  } catch {
    if (pendente === operacao) statusConversa.textContent = 'Sessão local encerrada. O servidor não confirmou o encerramento.';
  } finally {
    if (pendente === operacao) pendente = undefined;
  }
});

iniciar.addEventListener('click', () => novaSessao('Nova sessão iniciada.'));
document.getElementById('clear-chat').addEventListener('click', () => {
  if (formulario.dataset.estado === 'encerrada') {
    lista.replaceChildren();
    statusConversa.textContent = 'Histórico local apagado. A sessão continua encerrada.';
    iniciar.focus();
    return;
  }
  pendente?.abort();
  pendente = undefined;
  tentativa = undefined;
  lista.replaceChildren();
  formulario.reset();
  campo.setCustomValidity('');
  estado(cliente.conectado ? 'pronta' : 'local', 'Conversa limpa nesta página.');
  campo.focus();
});
novaSessao('', false);
controles.disabled = false;
if (cliente.conectado) {
  document.getElementById('connection').textContent = 'Homologação do Pzb Motor IA V0.3 neste computador. A conexão é confirmada ao receber uma resposta. Use apenas dados fictícios. O motor mantém um registro local da sessão.';
  enviar.textContent = 'Enviar mensagem';
} else {
  document.getElementById('connection').textContent = 'Motor indisponível neste endereço. As mensagens ficam como rascunhos nesta página.';
  enviar.textContent = 'Adicionar rascunho local';
}
