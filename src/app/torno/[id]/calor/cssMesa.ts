// Estilos de la mesa del cliente (prefijo mc- / cb-). Los usa también la página de Moldes.
export const CSS_MESA = 
`
.mc{background:#fff;border-radius:14px;overflow:hidden}
.mc-cab{display:flex;align-items:center;gap:12px;padding:12px 18px;border-bottom:1px solid var(--bd)}
.mc-panel{padding:14px 18px 40px;max-width:1400px;margin:0 auto}
.mc-estado{display:grid;grid-template-columns:1fr 2fr;gap:14px;height:420px}
.mc-estado>.mc-carta{border:1px solid var(--bd)!important;border-radius:16px}
.mc-blq{margin-top:12px;border:1px solid var(--bd);border-radius:16px;background:#fff}
.mc-bh{display:flex;align-items:center;gap:12px;padding:12px 16px;cursor:pointer}
.mc-bh .bt{font-size:15px;font-weight:600}.mc-bh .bq{font-size:12px;color:var(--grl)}
.mc-bh .res{margin-left:auto;text-align:right;font-size:13px;color:var(--gd)}.mc-bh .res small{display:block;font-size:11.5px;color:var(--grl)}
.mc-bh .fl{color:var(--grl);font-size:12px}
.mc-num{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:600;background:var(--gl);color:var(--gd);flex-shrink:0}
.mc-num.ok{background:var(--g);color:#fff}
.mc-bb{border-top:1px solid var(--bd);padding:12px 16px}
.mc-fijo{padding:0 16px 12px 56px;display:flex;flex-direction:column;gap:6px}
.mc-fijo .fl1{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.mc-fijo .fl1 .et{flex-basis:100%}
.mc-fijo .et{font-size:11px;color:var(--grl);margin-right:4px}
.mc-fijo .ch{font-size:11.5px;line-height:1.15;width:92px;height:92px;box-sizing:border-box;padding:8px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;text-align:center;background:var(--gl);border:2px solid var(--g);color:var(--gd);font-weight:600;overflow:hidden}
.mc-fijo .ch.pide{background:#fff;border-color:var(--bd);color:var(--n)}
.mc-fijo .ch.test{background:var(--ambl);border-color:var(--amb);color:#7A5800}
.mc-fijo .deseo{font-size:12px;color:var(--gr);font-style:italic}
.mc-compchk{display:inline-flex;align-items:center;gap:3px;margin-right:8px;font-size:10.5px;color:#B7791F;cursor:pointer}
.mc-ver{position:relative;display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 6px;font-size:11.5px;color:var(--grl)}
.mc-ver .tit b{color:var(--n);font-weight:600}
.mc-ver .pan{position:absolute;top:28px;right:0;max-height:340px;overflow:auto;z-index:5;background:#fff;border:1px solid var(--bd);border-radius:12px;box-shadow:0 10px 26px rgba(38,40,37,.14);padding:10px 12px;display:flex;flex-direction:column;gap:8px;max-width:560px}
.mc-ver .fila{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.mc-ver .fila>span{width:100%;font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--grl)}
.mc-ver button{font-family:inherit;font-size:11px;padding:2px 9px;border-radius:99px;border:1px solid var(--bd);background:#fff;color:var(--gr);cursor:pointer}
.mc-ver button.on{background:var(--g);border-color:var(--g);color:#fff}
.mc-modo{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mc-modo button{font-family:inherit;text-align:left;cursor:pointer;padding:10px 14px;border-radius:12px;border:1.5px solid var(--bd);background:#fff}
.mc-modo button.on{border-color:var(--g);background:var(--gl)}.mc-modo b{display:block;font-size:13.5px}.mc-modo span{font-size:11.5px;color:var(--gr)}
.mc-mesa2{display:grid;grid-template-columns:1fr 1fr;min-height:560px;border-top:1px solid var(--bd)}
@media(max-width:900px){.mc-estado,.mc-mesa2,.mc-modo{grid-template-columns:1fr;height:auto}}
.mc-top{min-height:56px;display:flex;align-items:center;gap:10px;padding:8px 18px;border-bottom:1px solid var(--bd);flex-wrap:wrap}
.mc-chip{font-size:11.5px;padding:3px 10px;border-radius:99px;background:var(--gl);color:var(--gd)}
.mc-guard{font-size:11px;color:var(--grl)}
.mc-fbar{display:flex;gap:6px;flex-wrap:wrap}
.mc-fch{display:flex;align-items:center;gap:7px;padding:5px 12px 5px 8px;border-radius:12px;border:1.5px solid var(--bd);background:#fff;text-align:left;line-height:1.15;font-family:inherit;cursor:pointer}
.mc-fch i{width:10px;height:10px;border-radius:50%}
.mc-fch b{font-size:12.5px;display:block;color:var(--n)}.mc-fch small{font-size:10px;color:var(--grl)}
.mc-fch.on{border-color:currentColor;box-shadow:0 4px 14px rgba(38,40,37,.08)}
.mc-mesa{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;height:calc(100vh - 76px);min-height:680px}
.mc-carta{padding:14px 20px;overflow:auto;min-width:0;display:flex;flex-direction:column}
.mc-carta.c1{border-right:1px solid var(--bd);border-bottom:1px solid var(--bd)}
.mc-carta.c2{border-bottom:1px solid var(--bd)}
.mc-carta.c3{border-right:1px solid var(--bd)}
.mc-h{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.mc-h .t{font-size:15px;font-weight:600}.mc-h .s{margin-left:auto;font-size:11px;color:var(--grl)}
.mc-lbl{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--grl);margin:10px 0 5px;font-weight:600}
.mc-nota{font-size:11.5px;color:var(--grl);margin-top:6px;line-height:1.4}
.mc-ig{font-size:11px;padding:3px 10px;border-radius:99px;border:1px solid var(--bd);background:#fff;color:var(--gr);cursor:pointer;font-family:inherit}
.mc-ig:hover{border-color:var(--g);color:var(--gd)}
.mc-seg{display:inline-flex;border:1px solid var(--bd);border-radius:10px;overflow:hidden}
.mc-seg button{border:0;background:#fff;padding:5px 11px;font-size:12px;border-right:1px solid var(--bd);cursor:pointer;font-family:inherit}
.mc-seg button:last-child{border-right:0}.mc-seg button.on{background:var(--g);color:#fff}
.mc-dato{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px dashed var(--bd);font-size:11.5px}.mc-dato span{color:var(--gr)}
/* cubo */
.cb-escena{perspective:1300px;cursor:grab;touch-action:none;user-select:none;flex:1;min-height:200px;display:grid;place-items:center;position:relative;border-radius:18px}
.cb-escena.grande{position:fixed;inset:28px;z-index:50;background:rgba(255,255,255,.82);backdrop-filter:blur(3px);box-shadow:0 20px 60px rgba(38,40,37,.18);border:1px solid var(--bd)}
.cb-cubo{position:relative;transform-style:preserve-3d}
.cb-f{position:absolute;left:0;top:0;border:1.5px solid var(--g);background:rgba(231,241,242,.55)}
.cb-tag{position:absolute;top:-22px;font-size:10px;font-weight:600;white-space:nowrap}
.cb-fecha{position:absolute;font-size:10px;color:var(--grl);white-space:nowrap}
.cb-haz{position:absolute;transform-origin:0 50%;pointer-events:none;background:linear-gradient(to bottom,var(--haz,#8FA9AD) 0%,#fff 38%,#fff 62%,var(--haz,#8FA9AD) 100%)}
.cb-btns{position:absolute;left:8px;top:8px;z-index:3;display:flex;gap:6px}
.mc-alc-b{display:flex;flex-direction:column;gap:8px;align-items:stretch;width:200px;flex-shrink:0}
.mc-alc-b .mc-alc-btn{width:100%;justify-content:flex-start}
.mc-alc-btn.on{background:var(--g);border-color:var(--g);color:#fff}
.mc-alc-btn{display:inline-flex;align-items:center;gap:6px;font-family:inherit;font-size:12.5px;padding:6px 12px;border-radius:99px;border:1px solid var(--bd);background:#fff;color:var(--gd);cursor:pointer}
.mc-alc-btn:hover{border-color:var(--g);background:var(--gl)}
.mc-alc-btn svg{width:15px;height:15px}
.cb-mini{width:30px;height:30px;border-radius:50%;border:1px solid var(--bd);background:#fff;color:var(--gr);display:inline-grid;place-items:center;font-size:14px;line-height:1;cursor:pointer;font-family:inherit;flex:none}
.cb-mini:hover{border-color:var(--g);color:var(--gd)}.cb-mini.on{background:var(--g);border-color:var(--g);color:#fff}
.cb-pop{position:absolute;left:0;top:38px;background:#fff;border:1px solid var(--bd);border-radius:12px;box-shadow:0 8px 24px rgba(38,40,37,.12);padding:10px 12px;width:270px;cursor:default}
/* a qué apunta */
.mc-glob{margin-bottom:12px}.mc-glob .lin{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:12px;color:var(--gr)}.mc-glob .lin b{color:var(--n)}.mc-glob .mc-ig{margin-left:auto}
.mc-gbar{position:relative;height:30px;border-radius:10px;overflow:hidden;display:flex;background:var(--bl);touch-action:none;user-select:none}
.mc-gseg{height:100%;display:flex;align-items:center;justify-content:center;gap:4px;font-size:11px;color:#fff;white-space:nowrap;overflow:hidden;min-width:0}
.mc-asa{position:absolute;top:0;bottom:0;width:14px;margin-left:-7px;cursor:ew-resize;display:grid;place-items:center;z-index:2}
.mc-asa::after{content:'';width:4px;height:18px;border-radius:3px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.15)}
.mc-tres{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;flex:1;min-height:200px}
.mc-tres.dos{grid-template-columns:repeat(2,1fr);flex:0 0 auto;min-height:0;height:140px}
.mc-gran{border:1.5px solid var(--bd);border-radius:18px;background:#fff;display:flex;flex-direction:column;min-width:0;overflow:hidden;transition:.2s}
.mc-gran:hover{border-color:var(--g);box-shadow:0 8px 24px rgba(90,150,158,.16)}
.mc-gcab{padding:12px 14px 6px;cursor:pointer;border-top:4px solid transparent}
.mc-gcab .gt{font-size:16px;font-weight:600;color:var(--n);display:flex;flex-wrap:wrap;align-items:baseline;gap:6px}
.mc-gcab .gt small{flex-basis:100%;font-size:11.5px;color:var(--gd);font-weight:600}
.mc-gcab .gs{display:block;font-size:11px;color:var(--grl);margin-top:2px}
.mc-gp{flex:1;padding:4px 14px 10px;overflow:auto;min-height:0}
.mc-vacio{color:var(--grl);font-size:12px;display:grid;place-items:center;height:100%;cursor:pointer}
.mc-fila{padding:5px 0;border-bottom:1px dashed var(--bd)}
.mc-fila .fl{display:flex;align-items:baseline;gap:6px;font-size:12px}.mc-fila .fn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-fila .fl b{color:var(--gd)}.mc-fila .et{font-size:10px;color:var(--grl)}
.mc-fila .fr{display:flex;align-items:center;gap:6px}
.mc-fila input[type=range]{flex:1;min-width:0;-webkit-appearance:none;appearance:none;height:6px;border-radius:6px;background:var(--bl);outline:none;margin:6px 0}
.mc-fila input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:var(--g);border:2px solid #fff;box-shadow:0 0 0 1px var(--g);cursor:pointer}
.mc-fila input[type=range]::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:var(--g);border:2px solid #fff;box-shadow:0 0 0 1px var(--g);cursor:pointer}
.mc-fila .fm{font-size:10.5px;color:var(--grl);white-space:nowrap;min-width:46px;text-align:right}
.mc-res{font-size:12px;color:var(--gr);line-height:1.5}.mc-res b{color:var(--n)}
/* comparativa */
.mc-comp{flex:1;display:grid;grid-template-columns:1fr 180px 1fr;gap:10px;min-height:0}
.mc-comp .cuerpo{position:relative;pointer-events:none;min-height:240px}
.mc-comp .lado{display:flex;flex-direction:column;justify-content:space-around}
.mc-call .cn{display:flex;justify-content:space-between;gap:6px;font-size:12.5px}.mc-call .cn span{font-size:10px;font-weight:600}
.mc-call .cb{height:5px;border-radius:3px;background:var(--bl);margin-top:3px;overflow:hidden}.mc-call .cb i{display:block;height:100%;border-radius:3px}
.mc-call .cv{font-size:10.5px;color:var(--grl);text-align:right}.mc-call .cv b{color:var(--gd)}
.mc-ley{display:flex;gap:12px;font-size:11px;color:var(--gr);margin-top:4px}.mc-ley i{display:inline-block;width:10px;height:5px;border-radius:2px;margin-right:4px;vertical-align:2px}
/* reparto */
.mc-tira{display:grid;gap:3px;margin-top:3px}
.mc-tira .ci{border:1px solid var(--bd);border-radius:8px;padding:3px 0;text-align:center;background:#fff;min-width:0;overflow:hidden}
.mc-tira .ci b{display:block;font-size:14px;line-height:1.1}.mc-tira .ci span{font-size:9.5px;color:var(--grl);white-space:nowrap}
.mc-tira.mc-num .ci{background:var(--g);border:0;color:#fff;font-size:11px;padding:4px 0;border-radius:5px}
.mc-tira.mc-num .ci.desc{background:#A9ABA6}
/* velos */
.mc-velo{position:fixed;inset:28px;z-index:60;background:rgba(255,255,255,.88);backdrop-filter:blur(4px);border:1px solid var(--bd);border-radius:22px;box-shadow:0 20px 60px rgba(38,40,37,.18);display:flex;flex-direction:column;padding:22px 26px}
.mc-velo .vh{display:flex;align-items:baseline;gap:12px;margin-bottom:14px}.mc-velo .vh b{font-size:20px}.mc-velo .vh span{color:var(--gr)}
.mc-velo .vc{flex:1;position:relative;min-height:0;overflow:auto}
.mc-velo .pie{display:flex;justify-content:flex-end;margin-top:12px}
.mc-ctl{display:flex;flex-direction:column;gap:12px}
.mc-f4{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--gr)}
.mc-paso{display:inline-flex;align-items:center;border:1px solid var(--bd);border-radius:10px;overflow:hidden}
.mc-paso button{border:0;background:#fff;width:30px;height:30px;font-size:16px;color:var(--gd);cursor:pointer}.mc-paso button:disabled{color:var(--bd)}
.mc-paso b{min-width:34px;text-align:center;font-size:15px;color:var(--n)}
.mc-aviso{display:flex;gap:8px;align-items:center;padding:8px 12px;border-radius:10px;background:var(--bl);font-size:13px}.mc-aviso .dot{width:8px;height:8px;border-radius:50%;background:var(--g);flex:none}
.mc-sescols{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}
.mc-sescol{border:1px solid var(--bd);border-radius:14px;padding:12px;background:#fff}
.mc-sescol h4{margin:0 0 2px;font-size:15px}.mc-sescol h4 span{font-size:11px;color:var(--grl);font-weight:400}.mc-sescol .cu{font-size:11px;color:var(--grl);margin-bottom:8px}
.mc-sescol .it{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;padding:4px 0;border-bottom:1px dashed var(--bd)}.mc-sescol .it span{color:var(--grl);white-space:nowrap}
.mc-sescol .it.gr{border:0;margin-top:8px;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--grl);font-weight:600}
.mc-sescol .it.tot{border:0;border-top:1.5px solid var(--n);margin-top:6px;font-weight:700}.mc-sescol .it.tot span{color:var(--n)}
.mc-esf{position:absolute;left:0;top:0;border-radius:50%;display:grid;place-items:center;text-align:center;font-size:12px;line-height:1.15;padding:8px;color:var(--gd);border:1.5px solid #cfe2e4;background:radial-gradient(circle at 35% 30%,#fff,var(--gl));cursor:pointer;user-select:none}
.mc-esf.suyo{border-color:var(--g)}.mc-esf.test{border-color:#D9B85C;border-style:dashed;color:#7A5800;background:radial-gradient(circle at 35% 30%,#fff,#FFF3D6)}.mc-esf.on{color:#fff;border-color:var(--gd);background:radial-gradient(circle at 35% 30%,#8fc0c6,var(--g))}
.mc-esfs{display:flex;flex-direction:column;gap:10px;margin-bottom:12px}
.mc-esfs .g{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.mc-esfs .et{flex-basis:100%;font-size:11px;color:var(--grl)}
.mc-esfs .deseo{font-size:12px;color:var(--gr);font-style:italic}
.mc-esfs .mc-esf{position:static;width:78px;height:78px;box-sizing:border-box;font-size:10.5px;padding:6px;overflow:hidden;cursor:default}
.mc-esf small{display:block;font-size:9.5px;opacity:.75;margin-top:2px}
.mc-cuads{display:flex;flex-wrap:wrap;gap:10px}
.mc-cuad{width:104px;height:104px;border-radius:14px;border:1.5px solid var(--bd);background:#fff;display:grid;place-items:center;text-align:center;padding:8px;font-size:13px;color:var(--n);cursor:pointer;font-family:inherit}
.mc-cuad.on{background:var(--gl);border-color:var(--g);color:var(--gd);font-weight:600}
.mc-zcols{display:grid;grid-template-columns:220px 1fr 1.3fr;gap:22px}
.mc-ztren{width:100%;border:1.5px solid var(--bd);border-radius:16px;background:#fff;padding:16px;text-align:left;margin-bottom:10px;cursor:pointer;font-family:inherit}
.mc-ztren b{display:block;font-size:16px}.mc-ztren span{font-size:11.5px;color:var(--gr)}.mc-ztren.on{background:var(--gl);border-color:var(--g)}
.mc-zsub{display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border-radius:12px;border:1.5px solid var(--bd);background:#fff;font-size:13.5px;cursor:pointer;font-family:inherit}
.mc-zsub.on{background:var(--gl);border-color:var(--g);color:var(--gd);font-weight:600}
.mc-ch{display:inline-block;margin:0 5px 6px 0;padding:5px 11px;border-radius:99px;border:1px solid var(--bd);background:#fff;font-size:12.5px;cursor:pointer;font-family:inherit}
.mc-ch.on{background:var(--gl);border-color:var(--g);color:var(--gd)}
.mc-tabla{width:100%;border-collapse:collapse;font-size:13px}
.mc-tabla th{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--grl);font-weight:600;text-align:right;padding:8px 10px;border-bottom:1px solid var(--bd)}
.mc-tabla th:first-child,.mc-tabla td:first-child{text-align:left}
.mc-tabla td{padding:7px 10px;border-bottom:1px dashed var(--bd);text-align:right;white-space:nowrap}
.mc-tabla tr.cap td{font-weight:700;border-bottom:1px solid var(--bd);padding-top:14px}.mc-tabla tr.cap td:first-child{color:var(--gd)}
.mc-tabla tr.tot td{font-weight:700;border-top:2px solid var(--n);border-bottom:0}
.mc-ranks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 26px;align-content:start}
.mc-ranks .rk h4{margin:0 0 8px;font-size:14px;display:flex;align-items:baseline;gap:8px}.mc-ranks .rk h4 span{font-size:11px;color:var(--grl);font-weight:400}
.mc-rkf{display:grid;grid-template-columns:20px 1fr 70px;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--bd)}
.mc-rkf .n{font-size:12px;color:var(--grl);font-weight:700}.mc-rkf .nm{font-size:13px}
.mc-rkf .br{height:6px;border-radius:6px;background:var(--bl);margin-top:4px;overflow:hidden}.mc-rkf .br i{display:block;height:100%;border-radius:4px}
.mc-rkf .v{text-align:right;font-size:12px;color:var(--gr)}.mc-rkf .v b{display:block;color:var(--n);font-size:13px}
.mc-fase{display:grid;grid-template-columns:14px 1fr 160px 220px 96px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px dashed var(--bd)}
.mc-fase .dot{width:12px;height:12px;border-radius:50%}
.mc-fase .acc{display:flex;gap:4px;justify-content:flex-end}
.mc-fase .acc button{width:28px;height:28px;border-radius:8px;border:1px solid var(--bd);background:#fff;color:var(--gr);cursor:pointer}.mc-fase .acc button:disabled{opacity:.3}
.mc-inicio{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:6px}
.mc-op{min-height:170px;padding:18px;border:1.5px solid var(--bd);border-radius:14px;background:#fff;text-align:left;display:flex;flex-direction:column;gap:6px;font-family:inherit;cursor:pointer}
.mc-op b{font-size:16px;color:var(--n)}.mc-op span{font-size:12.5px;color:var(--gr);line-height:1.35}.mc-op:disabled{opacity:.4;cursor:default}
.mc-op:not(:disabled):hover{border-color:var(--g)}
@media(max-width:900px){.mc-mesa{grid-template-columns:1fr;grid-template-rows:none;height:auto}.mc-carta{min-height:420px;border-right:0!important}.mc-ranks,.mc-inicio,.mc-zcols{grid-template-columns:1fr}}
.mc-rkf:has(.mc-rkc){grid-template-columns:20px 1fr 70px auto}.mc-rkc{display:flex;gap:4px;align-self:center}.mc-rkc button{font-size:11px;padding:2px 8px;border:1px solid var(--bd);border-radius:999px;background:#fff;color:var(--gr);cursor:pointer}.mc-rkc button.on{background:#E8A33D;border-color:#E8A33D;color:#fff}
.mc-rkcomp{margin-top:10px;padding-top:8px;border-top:1px solid var(--bl)}.mc-rkcomp .cab{display:flex;align-items:center;gap:8px;font-size:11.5px;color:#B7791F;margin-bottom:6px}.mc-rkcomp .cab span{flex:1}.mc-rkcomp .cab button{font-size:11px;padding:2px 9px;border:1px solid var(--bd);border-radius:999px;background:#fff;color:var(--gr);cursor:pointer}
.mc-rkb{margin-left:auto;display:flex;gap:4px}.mc-rkb button{font-size:11px;font-weight:500;padding:2px 9px;border:1px solid var(--bd);border-radius:999px;background:#fff;color:var(--gr);cursor:pointer}.mc-rkb button.on{border-color:#E8A33D;color:#B7791F}
.mc-rkf2{display:grid;grid-template-columns:1fr auto;gap:3px 10px;align-items:center;padding:6px 0;border-bottom:1px dashed var(--bd)}.mc-rkf2.cero{opacity:.45}
.mc-rkf2 .nm{font-size:13px}.mc-rkf2 .v{text-align:right;font-size:11.5px;color:var(--gr);white-space:nowrap}.mc-rkf2 .v b{color:var(--n);font-size:12.5px;margin-right:4px}
.mc-rkf2 .br{grid-column:1/-1;height:6px;border-radius:6px;background:var(--bl);overflow:hidden}.mc-rkf2 .br i{display:block;height:100%;border-radius:4px;background:#B8BAB5}
.mc-rkf2 .br.co{grid-column:1;grid-row:3;height:10px;cursor:ew-resize;touch-action:none}.mc-rkf2 .br.co i{background:#E8A33D}.mc-rkf2 .v.co{grid-column:2;grid-row:3;color:#B7791F}.mc-rkf2 .v.co b{color:#B7791F}
.mc-lin{display:flex;gap:10px;margin:2px 0 8px}.mc-linb{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px;border:1px solid var(--bd);border-radius:12px;background:#fff;color:var(--grl);cursor:pointer;font-family:inherit}
.mc-linb .ic{color:var(--c);opacity:.55;line-height:0}.mc-linb small{font-size:11px}.mc-linb.on{border-color:var(--c);box-shadow:inset 0 -3px 0 var(--c);color:var(--n)}.mc-linb.on .ic{opacity:1}
.mc-hojas{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}.mc-call.cero{opacity:.45}.mc-call .cb.co{height:15px;margin-top:-2px;margin-bottom:-5px;background:linear-gradient(var(--bl),var(--bl)) center/100% 5px no-repeat;cursor:ew-resize;touch-action:none}.mc-call .cb.co i{height:5px;margin-top:5px}
.mc-comp .lado{min-height:0;overflow:auto}
.mc-centro{display:flex;flex-direction:column;align-items:center;min-height:0}.mc-centro .cuerpo{flex:1;width:100%}.mc-hojab{font-family:inherit;font-size:13px;font-weight:600;border:none;background:none;color:var(--n);cursor:pointer;display:inline-flex;align-items:center;gap:7px;padding:2px 4px;white-space:nowrap}
.mc-cmp{border-left:1px solid var(--bl);padding-left:16px;overflow:auto;display:flex;flex-direction:column;gap:12px;font-size:11.5px;color:var(--grl)}
.mc-cmp .fila{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.mc-cmp .fila>span{width:100%;font-size:10.5px;text-transform:uppercase;letter-spacing:.05em}
.mc-cmp button{font-family:inherit;font-size:11.5px;padding:3px 10px;border-radius:99px;border:1px solid var(--bd);background:#fff;color:var(--gr);cursor:pointer}.mc-cmp button.on{background:var(--g);border-color:var(--g);color:#fff}.mc-cmp .tot{color:var(--n);font-size:12px;line-height:1.6}
.mc-comp{flex:1}
`
