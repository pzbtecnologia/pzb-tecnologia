'use strict';

const VERSAO_MOTOR = '1';

function validarRequisicaoMotorIA(requisicao) {
  const identificador = /^[a-zA-Z0-9_-]{1,80}$/;
  if (!requisicao || typeof requisicao.sessaoId !== 'string' || !identificador.test(requisicao.sessaoId) ||
      typeof requisicao.requisicaoId !== 'string' || !identificador.test(requisicao.requisicaoId) ||
      !['mensagem', 'encerrar'].includes(requisicao.acao)) throw new Error('Identificadores ou ação inválidos');
  if (requisicao.acao === 'mensagem' &&
      (typeof requisicao.texto !== 'string' || !requisicao.texto.trim() || requisicao.texto.length > 600)) {
    throw new Error('Informe uma mensagem de até 600 caracteres');
  }
  const campos = ['versao', 'acao', 'sessaoId', 'requisicaoId'];
  if (requisicao.acao === 'mensagem') campos.push('texto');
  if (Object.keys(requisicao).some(campo => !campos.includes(campo))) throw new Error('Campos incompatíveis com a ação');
}

function validarRespostaMotorIA(requisicao, resposta) {
  if (resposta?.versao !== VERSAO_MOTOR || resposta.sessaoId !== requisicao.sessaoId ||
      resposta.requisicaoId !== requisicao.requisicaoId) throw new Error('Resposta incompatível');
  if (resposta.estado === 'indisponivel') return { estado: 'indisponivel' };
  if (requisicao.acao === 'encerrar' && resposta.estado === 'encerrado') return { estado: 'encerrado' };
  if (requisicao.acao === 'mensagem' && resposta.estado === 'respondido' &&
      typeof resposta.texto === 'string' && resposta.texto.trim() && resposta.texto.length <= 4000) {
    return { estado: 'respondido', texto: resposta.texto.trim(), sessaoEncerrada: resposta.sessaoEncerrada === true };
  }
  throw new Error('Resposta inválida');
}

function criarClienteMotorIA(transporte, timeoutMs = 12000) {
  return {
    conectado: typeof transporte === 'function',
    async executar(requisicao, signal) {
      validarRequisicaoMotorIA(requisicao);
      if (typeof transporte !== 'function') return { estado: 'local' };
      const controller = new AbortController();
      const cancelar = () => controller.abort(signal?.reason);
      if (signal?.aborted) cancelar();
      else signal?.addEventListener('abort', cancelar, { once: true });

      const tempo = setTimeout(() => controller.abort(new DOMException('Tempo esgotado', 'TimeoutError')), timeoutMs);
      let interromper;
      const interrupcao = new Promise((_, reject) => {
        interromper = () => reject(controller.signal.reason);
        if (controller.signal.aborted) interromper();
        else controller.signal.addEventListener('abort', interromper, { once: true });
      });

      try {
        const operacao = Promise.resolve().then(() => {
          controller.signal.throwIfAborted();
          return transporte({ ...requisicao, versao: VERSAO_MOTOR }, controller.signal);
        });
        const resposta = await Promise.race([operacao, interrupcao]);
        return validarRespostaMotorIA(requisicao, resposta);
      } finally {
        clearTimeout(tempo);
        signal?.removeEventListener('abort', cancelar);
        controller.signal.removeEventListener('abort', interromper);
      }
    },
  };
}


/**
 * HTTPS ou HTTP no endereço IPv4 de loopback da homologação.
 */
function criarTransporteHttpMotorIA(caminho) {
  const loopback = /^http:\/\/127\.0\.0\.1(?::[0-9]+)?$/.test(window.location.origin);
  if (typeof caminho !== 'string' || !caminho.startsWith('/') || caminho.startsWith('//') ||
      caminho.includes('\\') || (window.location.protocol !== 'https:' && !loopback)) {
    throw new Error('O transporte exige HTTPS ou loopback local e um caminho na origem da plataforma');
  }
  const destino = new URL(caminho, window.location.origin);
  if (destino.origin !== window.location.origin || destino.search || destino.hash) {
    throw new Error('Caminho incompatível com o transporte');
  }

  return async (requisicao, signal) => {
    const resposta = await fetch(destino, {
      method: 'POST',
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(requisicao),
      signal,
    });
    if ([429, 503, 504].includes(resposta.status)) {
      return { versao: requisicao.versao, sessaoId: requisicao.sessaoId, requisicaoId: requisicao.requisicaoId, estado: 'indisponivel' };
    }
    if (!resposta.ok || !/^application\/json(?:\s*;|$)/i.test(resposta.headers.get('Content-Type') ?? '')) {
      throw new Error('Resposta HTTP incompatível com o Motor IA');
    }
    return resposta.json();
  };
}
