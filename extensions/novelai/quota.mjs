export function mountUsage({api,profiles}) {
    for (const profile of profiles) {
      const row = [...document.querySelectorAll('[data-edit-media]')].find(button => button.dataset.editMedia === profile.id)?.parentElement;
      if (!row) continue;
      const panel = document.createElement('div');
      panel.className = 'media-usage';
      panel.innerHTML = '<p role="status" aria-live="polite"></p><button>刷新 NovelAI 额度</button>';
      row.append(panel);
      const status = panel.querySelector('p'), button = panel.querySelector('button');
      const number = value => value === null ? '未提供' : String(value);
      async function refresh() {
        if (button.disabled || !panel.isConnected) return;
        button.disabled = true;
        status.textContent = '正在查询 NovelAI 额度…';
        try {
          const usage = await api('/media-profiles/'+encodeURIComponent(profile.id)+'/usage');
          let message = 'Anlas '+number(usage.anlas.total)+'（订阅 '+number(usage.anlas.subscription)+'，购买 '+number(usage.anlas.purchased)+'）';
          if (usage.v5) {
            message += ' · NAI 5 剩余 '+number(usage.v5.remainingPercent)+'%';
            if (usage.v5.purchasedPercent !== null) message += ' · 购买额度 '+usage.v5.purchasedPercent+'%';
            if (usage.v5.overdrawn) message += ' · 已透支';
            if (usage.v5.secondsPerPercent > 0) message += ' · 每 '+usage.v5.secondsPerPercent+' 秒恢复 1%';
            if (usage.v5.secondsPerPercent === 0) message += ' · 恢复暂停';
          } else message += ' · 当前账户未提供 NAI 5 用量信息';
          status.textContent = message+' · 查询于 '+new Date(usage.checkedAt).toLocaleTimeString();
        } catch (error) { status.textContent = '额度查询失败 · '+error.message; }
        finally { button.disabled = false; }
      }
      button.onclick = refresh;
      const observer = new MutationObserver(() => {
        if (!panel.isConnected) { window.removeEventListener('studio-media-completed', refresh); observer.disconnect(); }
      });
      observer.observe(document.body, {childList:true, subtree:true});
      window.addEventListener('studio-media-completed', refresh);
      void refresh();
    }
  }
