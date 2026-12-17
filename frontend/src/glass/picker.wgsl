// Adapted from arya3d, liquid-glass-webgpu (MIT, licenses/liquid-glass-webgpu.txt).
struct Geometry {
  origin: vec2f,
  extent: vec2f,
  resolution: vec2f,
  lift: f32,
  prism: f32,
  radius: f32,
  seconds: f32,
}

@group(0) @binding(0) var<uniform> lens: Geometry;
@group(0) @binding(1) var linear_sampler: sampler;
@group(0) @binding(2) var backdrop: texture_2d<f32>;

@vertex
fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let corners = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(corners[i], 0, 1);
}

fn sample_page(p: vec2f) -> vec3f {
  let uv = lens.origin + (p * lens.resolution.y / lens.resolution + 0.5) * lens.extent;
  return textureSampleLevel(backdrop, linear_sampler, uv, 0).rgb;
}

// Curved strips of reflected light remain visible even on a black page.
// Shift the three color samples across the strips, especially near the rim.
fn spectrum(distance: f32, spread: f32) -> vec3f {
  let rgb = distance + vec3f(-spread, 0, spread);
  return exp(-rgb * rgb);
}

fn prismGlass(p: vec2f, halfLine: f32, depth: f32, page: vec3f) -> vec3f {
  // Coordinates from each end, in units of capsule height.
  let left = p.x + halfLine + 0.5;
  let right = halfLine + 0.5 - p.x;
  let edge = 1.0 - depth;
  let base = vec3f(0.047) + page * 0.18 + 0.08 * edge * edge;
  let arc = p.y - 0.29 + 0.67 * left * left;
  let flare = spectrum(arc * 8.5, -0.55) * exp(-3.2 * left * left);
  let top = spectrum((p.y + 0.50 - 0.22 * exp(-3.0 * left)) * 11.0, 0.67);
  let stripe = p.y + 0.49 - 0.28 * exp(-2.8 * right);
  let glint = spectrum(stripe * 15.0, -0.38) * exp(-right * right);
  let lower = p.y - 0.48 + 0.43 * exp(-2.1 * right);
  let glow = spectrum(lower * 9.0, 0.8) * exp(-1.9 * right * right);
  let reflection = flare * vec3f(1, 1.15, 1.55) + glint * vec3f(0.76, 0.94, 1.35)
      + top * vec3f(0.78, 0.42, 0.88) * exp(-left * left)
      + glow * vec3f(0.84, 0.39, 0.55);
  // Narrow, near-white highlights where the reflected strips converge.
  let flash = exp(-85.0 * arc * arc - 18.0 * left * left);
  let glintTop = exp(-480.0 * stripe * stripe - 4.0 * right * right);
  let sheen = exp(-4.0 * (left - 0.92) * (left - 0.92)) * edge * edge;
  let white = 0.55 * flash + 0.34 * glintTop + 0.11 * sheen;
  return base + reflection * (0.30 + 0.6 * edge) + white;
}

// Moving folds in the reflected environment, independent of the lens outline.
fn fluidReflections(p: vec2f, depth: f32, t: f32) -> vec3f {
  let phase = p.x * 2.3 + 1.6 * sin(t * 1.15 + p.y * 3.2);
  let swell = sin(phase + t * 1.8) * 0.5 + 0.5;
  let ripple = sin(p.x * 4.1 - t * 2.35 + sin(phase));
  let band = abs(p.y + 0.06 * ripple) - 0.48 + 0.18 * swell * swell;
  let intensity = 0.5 + 0.5 * cos(phase - 1.45 * t + p.y * 4.8);
  let fringe = spectrum(band * (13.0 + 4.0 * ripple), 0.72 * sin(phase + t));
  let soft = spectrum((band + 0.13) * 7.0, -0.85);
  let rim = (1.0 - depth) * (1.0 - depth);
  return (fringe * (0.32 + rim) + soft * 0.14) * intensity * intensity;
}

@fragment
fn fragment(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  // Rounded rectangle in units of lens height. Radius 0.5 gives a capsule.
  let p = (pixel.xy - 0.5 * lens.resolution) / lens.resolution.y;
  let half_line = (lens.resolution.x / lens.resolution.y - 1.0) * 0.5;
  let radius = clamp(lens.radius, 0.0, 0.5);
  let inner = vec2f(half_line, 0.0) + (0.5 - radius);
  let delta = p - clamp(p, -inner, inner);
  let q = abs(p) - inner;
  let d = length(delta) + min(max(q.x, q.y), 0.0) - radius;
  let coverage = saturate(-d * lens.resolution.y);
  let depth = saturate(-d / 0.3);
  let theta = 1.57 * pow(depth, 0.25);
  let normal = normalize(vec3f(delta * pow(1.0 - depth, 3.0), 0.21));
  let grazing = 1.0 - normal.z;
  let fresnel = 0.04 + 0.96 * pow(grazing, 5.0);

  let g = p * sin(theta);
  let spread = g * 0.008 * (1.0 - 0.909 * normal.z);
  let refracted = vec3f(sample_page((p - spread) * sin(0.98 * theta)).r,
                        sample_page(g).g,
                        sample_page((p + spread) * sin(1.02 * theta)).b);

  if (lens.prism > 0.5) {
    var samplePos = p;
    var movingLight = vec3f(0);
    if (lens.seconds > 0.0) {
      let t = lens.seconds * 0.62;
      samplePos.y += 0.06 * sin(3.2 * p.x + 1.6 * t + sin(t + 4.0 * p.y));
      samplePos.x += 0.05 * cos(2.4 * p.x - t * 1.8 + 5.0 * p.y);
      movingLight = 0.55 * fluidReflections(p, depth, t);
    }
    let color = prismGlass(samplePos, half_line, depth, refracted) + movingLight;
    return vec4f(min(color, vec3f(1.0)) * coverage, coverage);
  }

  let light = normalize(vec3f(0.3, -0.5, 1.0));
  let halfway = normalize(light + vec3f(0, 0, 1));
  let shine = pow(max(dot(normal, halfway), 0.0), 32.0);
  let ring = saturate(1.6 + d * lens.resolution.y);
  let rim = ring * (0.25 + 2.0 * fresnel) + 0.15 * pow(grazing, 3.0);
  let tint = mix(refracted, vec3f(0.91, 0.88, 0.84), 0.34 - lens.lift * 0.12);
  let color = tint * (1.0 + 0.3 * fresnel) + rim + 0.11 * shine;
  return vec4f(min(color, vec3f(1.0)) * coverage, coverage);
}
