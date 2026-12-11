/** @type {import('tailwindcss').Config} */
const defaults = require("tailwindcss/colors");

// Spendsibly "Midnight" theme: the app's neutral (slate) and white classes are
// remapped to a dark, green-tinted palette, and every colour scale is flipped
// (50 <-> 950) so light tints become dark tints and dark text becomes light.
const invert = (scale) => {
  const keys = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
  return Object.fromEntries(keys.map((k, i) => [k, scale[keys[keys.length - 1 - i]]]));
};
const flipped = Object.fromEntries(
  ["red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky",
   "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose", "gray", "zinc", "neutral", "stone"]
    .map((name) => [name, invert(defaults[name])])
);
const slate = {
  50: "#0F1512", 100: "#1C2620", 200: "#26332B", 300: "#3A4A40", 400: "#8A9C90",
  500: "#A3B5A8", 600: "#B8C7BC", 700: "#C9D6CD", 800: "#DCE6DF", 900: "#E8F0EA", 950: "#F4F8F5",
};

module.exports = {
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
  	extend: {
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		fontFamily: {
  			sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
  		},
  		colors: {
  			...flipped,
  			slate,
  			white: '#18211C',
  			brand: {
  				DEFAULT: '#7BD88F',
  				dark: '#5FC476'
  			},
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}