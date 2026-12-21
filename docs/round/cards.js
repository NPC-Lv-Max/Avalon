// Hand-painted-style playing cards. Inline art may appear many times in the same scene.
(() => {
  let serial = 0;
  const palette = {
    back:     ['#091327','#172e50','#5175a0','#c7ecff'],
    mage:     ['#100e30','#282476','#5557ca','#82edff'],
    knight:   ['#081c25','#0d474e','#378e89','#abffe7'],
    assassin: ['#1b0918','#621733','#bd383f','#ff8f62'],
    shadow:   ['#140b25','#3c1754','#9252ae','#f4a4ff'],
    bless:    ['#05232e','#07605a','#4aa689','#fff1a2'],
    curse:    ['#21091c','#690d29','#dc2729','#ffae69']
  };
  const gold='url(#gold)', metal='url(#metal)', silver='url(#silver)', enamel='url(#enamel)';
  const ink='#110f22', white='#fff6ce', foil='#e7b569';
  const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const path=(d,fill=gold,stroke='none',width=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
  const line=(d,stroke=foil,width=1)=>path(d,'none',stroke,width);
  const circle=(x,y,r,c,stroke='none',w=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  const group=(transform,s)=>'<g transform="'+transform+'">'+s+'</g>';
  const pair=s=>s+group('translate(200 0) scale(-1 1)',s);
  const reflect=s=>s+group('translate(0 300) scale(1 -1)',s);
  const star=(x,y,size,c=white)=>group('translate('+x+' '+y+') scale('+size+')',path('M0 -1 Q.08 -.08 .7 0 Q.08 .08 0 1 Q-.08 .08 -.7 0 Q-.08 -.08 0 -1',c));
  const orbit=(n,s,x=100,y=150)=>repeat(n,i=>group('rotate('+i*360/n+' '+x+' '+y+')',s));
  const gradient=(name,colors,radial=false,end='100%')=>{
    const mode=radial?'radialGradient':'linearGradient';
    return '<'+mode+' id="'+name+'" '+(radial?'':'x2="'+end+'" y2="100%"')+'>'+colors.map((v,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+v+'"/>').join('')+'</'+mode+'>';
  };
  function border(tint,base) {
    const scroll=path('M15 46 V15 H46 Q22 19 19 27 Q15 36 15 46',gold)
      +line('M16 75 Q17 39 46 32 C64 28 62 14 49 17 C36 20 46 31 50 22 M35 35 Q14 49 19 33 C23 21 39 30 29 34 M18 116 Q23 81 36 66 Q60 40 83 36',foil,1.25)
      +path('M23 62 Q24 44 42 39 Q31 48 23 62 M44 37 Q56 32 71 16 Q70 32 44 37 M19 98 Q15 77 33 64 Q21 84 19 98')
      +path('M18 61 L21 69 L18 76 L15 69Z M74 19 L78 15 L82 19 L78 23Z',tint)
      +circle(38,42,1.8,white);
    const crest=pair(line('M97 16 Q74 45 47 53 M95 28 Q73 54 43 59')+star(68,48,4,foil))
      +path('M100 11 L114 32 L100 58 L86 32Z',gold)
      +path('M100 17 L111 32 L100 51 L89 32Z',base)
      +path('M100 22 L105 33 L100 43 L95 33Z',tint)
      +path('M100 22 L100 43 L95 33Z',white);
    return '<rect x="1" y="1" width="198" height="298" rx="12" fill="none" stroke="'+gold+'" stroke-width="2"/>'
      +'<rect x="6" y="6" width="188" height="288" rx="8" fill="none" stroke="'+gold+'" stroke-width="3"/>'
      +'<rect x="11" y="11" width="178" height="278" rx="4" fill="none" stroke="'+foil+'" stroke-width=".7"/>'
      +reflect(pair(scroll)+crest)
      +pair(path('M9 150 L16 134 L23 150 L16 166Z',gold)+path('M12 150 L16 139 L20 150 L16 161Z',base)+circle(16,150,2,tint));
  }
  function castle(){
    const tower=(x,y,k)=>group('translate('+x+' '+y+') scale('+k+')',
      path('M-7 65 V0 H7 V65Z',silver,ink)
      +path('M-7 0 H0 V65 H-7Z','#526584')
      +path('M-10 0 L0 -33 L10 0Z',gold,ink)
      +path('M0 -33 L10 0 H0Z','#cf843d')
      +line('M0 -33 V-42',foil)+circle(0,-42,1.5,white)
      +repeat(3,i=>path('M-2 '+(i*13+11)+'v-5q2 -4 4 0v5z',white,ink,.7)));
    return '<clipPath id="portal"><path d="M28 204V130 Q28 78 100 47 Q172 78 172 130V204 Q100 261 28 204"/></clipPath>'
      +'<g clip-path="url(#portal)">'
      +path('M20 40H180V250H20Z','url(#sky)')
      +circle(100,120,40,'#94bac9')+circle(100,120,38,white)
      +path('M20 145 L54 116 L76 147 L118 150 L153 125 L180 143 V200H20Z','#647c92')
      +path('M20 128 L60 156 L125 155 L180 120V235H20Z','#344563')
      +tower(73,147,.8)+tower(126,149,.8)+tower(100,119,1.12)
      +path('M55 189V154H145V189Z',silver,ink)
      +tower(55,165,.56)+tower(145,165,.56)
      +path('M82 187V147 L100 126 L118 147 V187Z',silver,ink)
      +path('M80 149 L100 123 L120 149 L100 134Z',gold,ink)
      +path('M91 185 V163 Q100 145 109 163V185Z',gold,ink)
      +circle(100,144,3,white,ink)
      +path('M20 185 H180V250H20Z','#193352')
      +path('M91 183 H109 Q154 194 104 203 T120 229 H77 Q37 216 94 201 T91 183Z',gold)
      +pair(path('M25 170 L56 183 L78 187 L65 192 L25 196Z','#101e37'))
      +star(66,97,11)+star(135,102,6)+star(130,86,4)+star(105,211,5)
      +'</g>'
      +pair(line('M100 47 Q28 78 28 130V204 Q53 224 100 233',gold,2)
        +line('M100 41 Q23 74 23 131V206 Q54 231 100 238',foil,1))
      +path('M87 58 Q100 77 113 58 Q100 90 87 58',white);
  }
  function mage(tint){
    return path('M96 142 L104 142 L101 226 L100 239 L98 226Z',metal,ink)
      +path('M91 178 L100 192 L109 178 L100 216Z',gold,ink)
      +pair(path('M99 180 C91 141 26 146 69 87 C59 130 87 119 100 156Z',metal,ink)
        +path('M93 157 Q32 139 45 110 Q47 126 76 130 Q75 143 93 157',gold,ink))
      +orbit(12,path('M100 65 L104 86 H96Z',gold),100,109)
      +circle(100,109,30,metal,ink,1.5)
      +circle(100,109,25,'#21195b',white)
      +path('M67 109 Q100 74 133 109 Q100 143 67 109Z',tint,ink,2)
      +circle(100,109,13,'#399bbe',ink,1.5)
      +path('M100 97 Q110 109 100 121 Q90 109 100 97',ink)
      +circle(106,104,3.7,'#fff')+circle(100,161,7,tint,ink,2)
      +star(51,92,13,tint)+star(155,98,9)+star(61,171,11)+star(131,180,15,tint)+star(120,211,6);
  }
  function knight(tint){
    const shape='M100 80 Q122 99 159 98 Q157 192 100 220 Q43 192 41 98 Q78 99 100 80Z';
    return path(shape,metal,ink,2)
      +group('translate(100 150) scale(.86) translate(-100 -150)',path(shape,enamel,white,2))
      +path('M100 94 V209 Q143 177 150 106 Q118 106 100 94Z','#154147')
      +pair(path('M98 130 L86 127 C89 117 76 117 81 130 L67 117 L66 137 L76 135 Q85 137 88 146 L72 160 L64 150 L67 170 L87 160 L92 175 L80 172 L95 194 L99 188Z',gold,ink,1.3))
      +path('M100 104 L106 124 L113 130 L108 146 L100 179 L92 146 L87 130 L94 124Z',metal,ink)
      +path('M100 121 L106 139 L100 153 L94 139Z',tint,ink,1.4)
      +pair(circle(48,104,2.4,white,ink)+circle(62,173,2,white,ink))
      +star(100,86,14)+star(145,142,7);
  }
  function assassin(tint){
    return path('M33 206 L57 169 L46 159 C42 125 67 84 100 74 C136 87 159 126 154 159 L144 174 L167 206 Q100 235 33 206Z','#1f1125',ink,2)
      +pair(path('M100 74 Q50 90 44 159 Q61 120 100 107Z',enamel)
        +path('M99 105 L52 134 Q65 110 86 101 L65 109Z','#d54751')
        +path('M52 145 Q62 180 97 196 L62 167Z','#8f2444')
        +line('M100 107 Q60 116 45 159',foil,2))
      +path('M100 116 L131 129 L124 157 L100 182 L76 157 L69 129Z',metal,ink,2)
      +path('M100 121 L127 132 L120 155 L100 176Z','#7a3441')
      +pair(path('M73 131 L96 141 L94 148 L80 143Z',ink)+line('M81 139L92 143',tint,2))
      +path('M100 134 L107 151 L100 169 L93 151Z',gold,ink)
      +group('rotate(-47 100 190)',path('M96 131H104V163H96Z',metal,ink)+circle(100,132,6,gold,ink)
        +path('M92 162 H108 L105 231 L100 259 L95 231Z',silver,ink,1.4)
        +path('M100 163 H108 L105 231 L100 259Z','#67728e')
        +path('M75 153 L91 158 H109 L125 153 L118 166 L100 170 L82 166Z',metal,ink)
        +circle(100,164,5,'#d63549',ink))+star(139,226,9);
  }
  function shadow(tint){
    return circle(108,117,51,tint)+circle(104,120,48,'#25153d')
      +star(144,81,16)+star(73,90,7)
      +path('M36 205 Q67 179 69 144 C66 107 88 88 109 103 L121 115 L154 125 L121 136 Q111 151 131 171 L154 183 L138 182 L153 198 L129 193 L134 208 L97 201 L73 219 L75 206 L48 218 L56 202Z','#101125',tint,1.4)
      +path('M121 116 L153 125 L117 130Z',gold,ink)
      +line('M100 107 Q116 108 119 118 L150 125',tint)
      +path('M68 151 Q68 90 104 103 Q73 113 90 139 Q78 136 74 158Z','#59488b')
      +path('M90 114 L111 119 L102 127Z',tint)
      +circle(103,121,2.8,'#fff')
      +repeat(5,i=>group('translate('+(i*9)+' '+(i*3)+') rotate('+(-i*11+21)+' 81 147)',path('M80 146 Q83 169 68 197 L84 183 L91 155Z','#38275d','#9474bd')))
      +line('M85 181 Q104 160 105 137 M112 150 Q115 177 130 182',foil,1.5)
      +star(45,169,7)+star(142,160,8,tint);
  }
  function bless(tint){
    return orbit(16,path('M100 63 L103 91 H97Z',white),100,102)
      +pair(path('M67 112 C5 113 60 169 88 160 L84 151 Q41 123 70 122Z',metal,ink,1.7))
      +path('M95 147 H105 L108 188 L131 201 L132 209 H68 L69 201 L92 188Z',metal,ink,2)
      +path('M54 107 H146 Q139 166 100 169 Q61 166 54 107Z',metal,ink,2)
      +path('M56 117 Q100 126 144 117 L140 130 Q100 143 60 130Z','#916024',ink)
      +pair(circle(73,127,3,tint)+circle(83,129,2,white))
      +path('M100 115 L112 135 L100 153 L88 135Z',gold,ink)
      +path('M100 121 L107 135 L100 146 L93 135Z',enamel,ink)
      +path('M100 121 L100 146 L93 135Z',tint)
      +path('M52 106 Q100 95 148 106 L146 114 Q100 122 54 114Z',gold,ink)
      +path('M57 105 Q100 99 143 105 Q100 115 57 105Z',white)
      +circle(100,177,7,gold,ink)+line('M70 201 H130',ink,1.5)
      +star(100,87,22)+star(80,91,7)+star(128,88,10)+star(76,139,12);
  }
  function curse(tint){
    return path('M100 72 L140 114 L147 160 L100 224 L52 165 L61 114Z','#280d25',tint,2)
      +path('M100 72 L88 120 L61 114Z M116 126 L140 114 L147 160 L116 179Z M52 165 L91 180 L100 224Z','#b9183f')
      +path('M100 72 L116 126 L88 120Z M61 114 L88 120 L52 165Z M116 179 L147 160 L100 224Z','#f94c44')
      +path('M100 72 L140 114 L116 126Z M116 179 L100 224 L91 180Z','#671533')
      +path('M88 120 L116 126 L116 179 L91 180Z','#400b27')
      +path('M61 114 L88 120 L100 72 L96 109Z M140 114 L147 160 L133 126Z',tint)
      +path('M48 133 L101 151 L89 131 L151 152 L104 144 L113 164Z M90 152 L91 171 L73 199 L86 169 L82 148Z M100 139 L113 119 L108 95 L118 121Z',tint)
      +line('M60 139 L106 157 L96 137 L140 150 M88 148 L88 170 L77 190',white,2)
      +path('M41 127 L49 111 L50 131Z M143 103 L156 96 L151 117Z M154 173 L166 157 L161 178Z M47 172 L60 195 L41 188Z',enamel,tint)
      +star(98,148,18)+star(75,107,7)+star(133,180,8,tint);
  }
  const icons={back:castle,mage,knight,assassin,shadow,bless,curse};
  function art(kind) {
    const [base,mid,bright,tint]=palette[kind];
    const uid='avalonCard'+(++serial)+'-';
    const defs=gradient('gold',['#985120','#f2c767','#fff6bc','#bc7d35','#fbe8a3'])
      +gradient('metal',['#a96c28','#ffdf85','#fff9d9','#d28c31','#935224','#fbd574'])
      +gradient('silver',['#657c91','#fffdeb','#a4bed2','#fff6e2'])
      +gradient('sky',['#0b1935','#1c3a68','#c79566'],false,'0%')
      +gradient('enamel',[bright,mid,base])+gradient('wash',[bright,mid,base],true);
    const halo=kind==='back'?'':orbit(24,path('M100 75 L103 101 H97Z',bright))
      +circle(100,150,73,'none',foil,.9)
      +circle(100,150,68,'none',foil,.75)
      +orbit(24,circle(100,79.5,1.1,white))
      +reflect(star(100,65,7,tint)+star(66,74,4,tint)+star(134,74,4,tint));
    const svg='<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 200 300" width="100%" height="100%" stroke-linejoin="round" stroke-linecap="round">'
      +'<defs>'+defs+'</defs><rect width="200" height="300" rx="13" fill="url(#wash)"/>'
      +halo+border(tint,base)+icons[kind](tint)+'</svg>';
    return svg.replace(/id="/g,'id="'+uid).replace(/url\(#/g,'url(#'+uid);
  }
  window.Cards={art};
})();
