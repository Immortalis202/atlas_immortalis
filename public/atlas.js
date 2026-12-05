// Illustrate hyperbolic geodesics as circular arcs orthogonal to the disk.
const canvas = document.querySelector("#disk");
const context = canvas.getContext("2d");
if (context) {
  const radius = 218;
  context.translate(360, 285);
  const disk = () => {
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
  };
  disk();
  context.fillStyle = "#181a2b";
  context.fill();
  context.save();
  context.clip();
  for (let x = -radius; x <= radius; x += 22) {
    for (let y = -radius; y <= radius; y += 22) {
      context.fillStyle = "#34374f";
      context.fillRect(x, y, 1.6, 1.6);
    }
  }
  const geodesic = (bearing, halfAngle, color) => {
    const offset = radius / Math.cos(halfAngle);
    const arcRadius = radius * Math.tan(halfAngle);
    context.beginPath();
    context.arc(offset * Math.cos(bearing), offset * Math.sin(bearing), arcRadius, 0, Math.PI * 2);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.stroke();
  };
  for (let i = 0; i < 7; i++) {
    const angle = i * Math.PI * 2 / 7 - Math.PI / 2;
    geodesic(angle, Math.PI / 7, "#8679bb");
    geodesic(angle, Math.PI * 2 / 7, "#cabbf9");
    context.fillStyle = "#f4d0a6";
    context.beginPath();
    context.arc(Math.cos(angle) * radius * .59, Math.sin(angle) * radius * .59, 3.5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  disk();
  context.strokeStyle = "#9c90d0";
  context.lineWidth = 1.5;
  context.stroke();
}
