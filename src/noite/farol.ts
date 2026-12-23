/** x: quanto da luz alta está ligada, de 0 a 1. */
export const farolDoJogador = { alta: 0 };

/**
 * O desenho do farol de quem joga, no lugar do cone redondo: dois fachos lado a lado, o corte da luz baixa na linha do horizonte, que
 * sobe do lado da calçada, e o miolo comprido da luz alta. `paraLuz` aponta do ponto para a lâmpada e `eixo` para trás do carro.
 * No chão a luz chega quase de lado: os faróis de verdade jogam nele muito mais que na parede, e aqui também. Logo
 * na frente do para-choque o facho é mais fraco, para não estourar. E ali a luz é calculada como se viesse um pouco de cima (SOBE):
 * rente ao chão, cada grão do asfalto e da grama viraria uma lasca branca.
 */
export const FACHO = /* glsl */ `
#if NUM_SPOT_LIGHTS > 0
#define SOBE 0.3
/** De 0, numa parede, a 1, no chão. */
float ntNoChao( vec3 n ) {
	float v = max( dot( n, viewMatrix[ 1 ].xyz ), 0.0 );
	return v * v;
}
float ntFacho( vec3 paraLuz, vec3 eixo, float longe, vec3 n ) {
	vec3 frente = -eixo, cima = viewMatrix[ 1 ].xyz;
	vec3 lado = normalize( cross( frente, cima ) );
	cima = cross( lado, frente );
	float ao = max( -dot( paraLuz, frente ), 0.05 );
	vec2 p = vec2( -dot( paraLuz, lado ), -dot( paraLuz, cima ) ) / ao;
	vec2 h = p.x + vec2( 0.62, -0.62 ) / max( longe * ao, 0.8 );
	h *= h;
	vec2 lobo = exp( -h * 16.0 ) + 0.34 * exp( -h * 2.2 );
	float corte = 0.12 * clamp( p.x, 0.0, 0.3 ) - 0.006;
	float baixa = 0.05 + 0.95 * smoothstep( corte + 0.03, corte - 0.012, p.y );
	float alta = ntJanela.w * 2.4 * exp( -p.x * p.x * 14.0 - ( p.y - 0.01 ) * ( p.y - 0.01 ) * 90.0 );
	float noChao = ntNoChao( n ), desce = abs( p.y );
	float rua = 1.15 * desce / ( ( desce + 0.022 ) * ( desce + SOBE ) ) * mix( 1.0, 0.34, smoothstep( 0.04, 0.2, -p.y ) );
	return ( ( lobo.x + lobo.y ) * baixa * 0.62 + alta ) * mix( 0.5, rua, noChao );
}
#endif
`;
