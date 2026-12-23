(function (global) {
  "use strict";

  const TAU = Math.PI * 2;
  const INK = "#24222a";
  const PAPER = "#fffdf8";

  function pulse(t, speed, phase) {
    return Math.sin(TAU * (t * speed + (phase || 0)));
  }

  function setup(ctx, background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 400, 400);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
  }

  function path(ctx, points, close) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    if (close) ctx.closePath();
  }

  function fillStroke(ctx, fill) {
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  }

  function ellipse(ctx, x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    fillStroke(ctx, fill);
  }

  function dot(ctx, x, y, radius, fill) {
    ctx.save();
    ctx.fillStyle = fill || INK;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function line(ctx, x1, y1, x2, y2, width) {
    ctx.save();
    if (width) ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function motionMarks(ctx, x, y, flip) {
    ctx.save();
    ctx.lineWidth = 6;
    const side = flip ? -1 : 1;
    line(ctx, x, y, x + 34 * side, y - 16, 6);
    line(ctx, x + 2 * side, y + 17, x + 43 * side, y + 15, 6);
    line(ctx, x - 1 * side, y + 34, x + 29 * side, y + 49, 6);
    ctx.restore();
  }

  function keyboard(ctx, y, tilt) {
    ctx.save();
    ctx.translate(200, y);
    ctx.rotate(tilt || 0);
    path(ctx, [[-131, -15], [125, -15], [148, 48], [-151, 48]], true);
    fillStroke(ctx, "#a7b8d3");
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#49536a";
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 9; col += 1) {
        ctx.strokeRect(-121 + col * 28 + row * 3, -4 + row * 15, 19, 9);
      }
    }
    ctx.restore();
  }

  function drawKeyboardCat(ctx, t) {
    setup(ctx, "#e8e4f3");
    const beat = pulse(t, 10);
    const shake = pulse(t, 20) * 2;

    ctx.save();
    ctx.translate(shake, Math.abs(beat) * 2);
    ellipse(ctx, 200, 258, 118, 94, "#efac63");
    path(ctx, [[112, 132], [128, 64], [178, 119]], true);
    fillStroke(ctx, "#efac63");
    path(ctx, [[222, 119], [274, 63], [291, 137]], true);
    fillStroke(ctx, "#efac63");
    path(ctx, [[128, 113], [137, 84], [159, 117]], true);
    ctx.lineWidth = 5;
    fillStroke(ctx, "#ef8290");
    path(ctx, [[242, 117], [271, 85], [281, 124]], true);
    fillStroke(ctx, "#ef8290");
    ctx.lineWidth = 9;
    ellipse(ctx, 201, 173, 101, 84, "#f3b66f");
    ellipse(ctx, 201, 190, 61, 52, "#fff4dd");
    dot(ctx, 164, 159, 9);
    dot(ctx, 239, 159, 9);
    dot(ctx, 201, 181, 8, "#814d39");
    ctx.beginPath();
    ctx.arc(201, 190, 24, 0.2, Math.PI - 0.2);
    ctx.stroke();
    line(ctx, 140, 187, 83, 176, 5);
    line(ctx, 143, 201, 80, 205, 5);
    line(ctx, 260, 187, 319, 176, 5);
    line(ctx, 259, 201, 323, 207, 5);

    const leftY = beat > 0 ? 245 : 282;
    const rightY = beat > 0 ? 282 : 245;
    ctx.save();
    ctx.translate(143, leftY);
    ctx.rotate(-0.3 + beat * 0.1);
    ellipse(ctx, 0, 0, 36, 52, "#f3b66f");
    ctx.restore();
    ctx.save();
    ctx.translate(258, rightY);
    ctx.rotate(0.3 - beat * 0.1);
    ellipse(ctx, 0, 0, 36, 52, "#f3b66f");
    ctx.restore();
    ctx.restore();

    keyboard(ctx, 286 + Math.abs(beat) * 3, beat * 0.015);
    motionMarks(ctx, 93, 231, true);
    motionMarks(ctx, 307, 231, false);
    ctx.fillStyle = "#75bde7";
    ctx.beginPath();
    ctx.moveTo(300, 106);
    ctx.quadraticCurveTo(323, 137, 299, 145);
    ctx.quadraticCurveTo(276, 136, 300, 106);
    ctx.fill();
  }

  function banknote(ctx, x, y, angle, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#80ca91";
    ctx.fillRect(-37, -20, 74, 40);
    ctx.strokeRect(-37, -20, 74, 40);
    ellipse(ctx, 0, 0, 10, 13, "#d8f0c7");
    ctx.restore();
  }

  function drawMoneyHamster(ctx, t) {
    setup(ctx, "#dff2e8");
    const bounce = Math.abs(pulse(t, 3));
    const fan = Math.min(1, (t * 2) % 1 * 1.5);

    ctx.save();
    ctx.translate(0, -bounce * 9);
    ellipse(ctx, 200, 258, 112, 84, "#c98452");
    ellipse(ctx, 116, 131, 43, 43, "#d89a68");
    ellipse(ctx, 284, 131, 43, 43, "#d89a68");
    ellipse(ctx, 116, 131, 21, 21, "#f2bdbe");
    ellipse(ctx, 284, 131, 21, 21, "#f2bdbe");
    ellipse(ctx, 200, 186, 110, 91, "#d89a68");
    ellipse(ctx, 200, 206, 76, 63, "#f8dcba");
    ellipse(ctx, 145, 177, 31, 26, "#efb1ad");
    ellipse(ctx, 255, 177, 31, 26, "#efb1ad");
    dot(ctx, 162, 157, 10);
    dot(ctx, 238, 157, 10);
    dot(ctx, 200, 184, 8, "#8b5446");
    ctx.beginPath();
    ctx.arc(200, 194, 27, 0.08, Math.PI - 0.08);
    ctx.stroke();

    ctx.save();
    ctx.translate(124, 242);
    ctx.rotate(-0.8 - pulse(t, 4) * 0.25);
    ellipse(ctx, 0, 0, 31, 53, "#d89a68");
    ctx.restore();
    ctx.save();
    ctx.translate(276, 242);
    ctx.rotate(0.8 + pulse(t, 4) * 0.25);
    ellipse(ctx, 0, 0, 31, 53, "#d89a68");
    ctx.restore();
    ctx.restore();

    const notes = [
      [-118, -52, -1.1], [-72, -103, -0.7], [-18, -126, -0.2],
      [42, -116, 0.35], [94, -82, 0.8], [125, -31, 1.15]
    ];
    for (let i = 0; i < notes.length; i += 1) {
      const phase = (t * 1.8 + i * 0.14) % 1;
      const spread = 0.25 + Math.sin(phase * Math.PI) * fan;
      banknote(ctx, 200 + notes[i][0] * spread, 247 + notes[i][1] * spread - phase * 50,
        notes[i][2] + pulse(t, 2, i / 8) * 0.12, 0.75 + 0.25 * spread);
    }
    motionMarks(ctx, 79, 215, true);
    motionMarks(ctx, 321, 215, false);
  }

  function drawCoffeeDuck(ctx, t) {
    setup(ctx, "#fff1c9");
    const run = pulse(t, 6);
    const hop = Math.abs(run) * 9;
    const lean = run * 0.035;

    ctx.save();
    ctx.translate(0, -hop);
    ctx.rotate(lean);
    ellipse(ctx, 193, 245, 104, 86, "#f4cc53");
    ellipse(ctx, 196, 151, 94, 78, "#f8d96b");
    dot(ctx, 168, 138, 10);
    dot(ctx, 232, 138, 10);
    path(ctx, [[174, 166], [260, 153], [261, 183], [176, 190]], true);
    fillStroke(ctx, "#ef914f");
    line(ctx, 218, 170, 258, 168, 4);
    ctx.save();
    ctx.translate(123, 230);
    ctx.rotate(-0.55 + run * 0.18);
    ellipse(ctx, 0, 0, 30, 58, "#f8d96b");
    ctx.restore();

    ctx.save();
    ctx.translate(276, 221);
    ctx.rotate(0.3 + run * 0.08);
    ellipse(ctx, 0, 0, 31, 55, "#f8d96b");
    ctx.translate(25, -8);
    ctx.rotate(-0.25);
    ctx.fillStyle = "#fdfcf9";
    ctx.fillRect(-33, -37, 66, 75);
    ctx.strokeRect(-33, -37, 66, 75);
    ctx.beginPath();
    ctx.arc(37, 0, 18, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = "#a96442";
    ctx.fillRect(-27, -29, 54, 18);
    line(ctx, 13, -37, 27, -72, 6);
    ctx.restore();

    const lx = run > 0 ? -27 : 27;
    const rx = run > 0 ? 27 : -27;
    line(ctx, 163, 302, 163 + lx, 335, 10);
    line(ctx, 224, 302, 224 + rx, 335, 10);
    line(ctx, 163 + lx, 335, 132 + lx, 335, 11);
    line(ctx, 224 + rx, 335, 255 + rx, 335, 11);
    ctx.restore();

    ctx.fillStyle = "#a96442";
    const drop = (t * 3) % 1;
    dot(ctx, 333 + drop * 18, 114 + drop * 68, 7 - drop * 3, "#a96442");
    motionMarks(ctx, 91, 254, true);
  }

  function drawTableFlipBunny(ctx, t) {
    setup(ctx, "#f8e0e7");
    const flip = t < 0.5 ? 0 : Math.min(1, (t - 0.5) * 4);
    const ease = flip * flip * (3 - 2 * flip);
    const fury = t < 0.5 ? 0 : Math.abs(pulse(t, 12)) * 4;

    ctx.save();
    ctx.translate(fury, 0);
    ellipse(ctx, 200, 264, 102, 82, PAPER);
    ctx.save();
    ctx.translate(148, 104);
    ctx.rotate(-0.17 - ease * 0.08);
    ellipse(ctx, 0, 0, 37, 82, PAPER);
    ctx.restore();
    ctx.save();
    ctx.translate(252, 104);
    ctx.rotate(0.17 + ease * 0.08);
    ellipse(ctx, 0, 0, 37, 82, PAPER);
    ctx.restore();
    ellipse(ctx, 200, 177, 102, 87, PAPER);
    ellipse(ctx, 145, 192, 28, 23, "#f6b8c1");
    ellipse(ctx, 255, 192, 28, 23, "#f6b8c1");

    if (ease < 0.12) {
      line(ctx, 154, 160, 174, 160, 8);
      line(ctx, 226, 160, 246, 160, 8);
      ctx.beginPath();
      ctx.arc(200, 187, 24, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      line(ctx, 148, 153, 177, 166, 8);
      line(ctx, 223, 166, 252, 153, 8);
      ctx.fillStyle = "#e87984";
      ctx.beginPath();
      ctx.ellipse(200, 193, 25, 34, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      line(ctx, 126, 124, 101, 100, 7);
      line(ctx, 142, 111, 132, 78, 7);
      line(ctx, 274, 124, 299, 100, 7);
      line(ctx, 258, 111, 268, 78, 7);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(200, 293 - ease * 115);
    ctx.rotate(-ease * 2.35);
    path(ctx, [[-140, -19], [140, -19], [122, 26], [-123, 26]], true);
    fillStroke(ctx, "#bd8e67");
    line(ctx, -103, 24, -119, 83, 13);
    line(ctx, 103, 24, 119, 83, 13);
    ctx.restore();

    ctx.save();
    ctx.translate(121, 252 - ease * 30);
    ctx.rotate(-0.9 - ease * 0.9);
    ellipse(ctx, 0, 0, 27, 52, PAPER);
    ctx.restore();
    ctx.save();
    ctx.translate(279, 252 - ease * 30);
    ctx.rotate(0.9 + ease * 0.9);
    ellipse(ctx, 0, 0, 27, 52, PAPER);
    ctx.restore();

    if (ease > 0.2) {
      motionMarks(ctx, 66, 184, true);
      motionMarks(ctx, 334, 184, false);
    }
  }

  global.motionTemplates = [
    { name: "疯狂敲键盘", lines: ["收到收到", "马上安排"], draw: drawKeyboardCat },
    { name: "预算都给你", lines: ["这点预算", "全给你花"], draw: drawMoneyHamster },
    { name: "迟到也要喝", lines: ["快迟到了", "先喝一口"], draw: drawCoffeeDuck },
    { name: "冷静掀桌", lines: ["我很冷静", "掀桌了啊"], draw: drawTableFlipBunny }
  ];
})(typeof window !== "undefined" ? window : globalThis);
