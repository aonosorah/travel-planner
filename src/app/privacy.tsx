import {router} from 'expo-router';
import {Text} from 'react-native';
import {useLocale} from '../components/locale';
import {Button,Card,Heading,Screen,useAppStyles} from '../components/ui';
export default function Privacy(){
  const {t:tr}=useLocale();
  const {locale,t}=useLocale(),s=useAppStyles(),pt=locale==='pt-BR';
  return <Screen><Heading title={t('Privacy & terms')} subtitle={pt?'Informações da versão de teste':'Beta information'}/><Button label={tr("Profile")} onPress={()=>router.navigate('/profile')}/>
    <Card><Text style={s.cardTitle}>{t('Privacy overview')}</Text>
      <Text style={s.subtitle}>{pt?'O Gachi armazena dados de conta, perfil, amizades, viagens, atividades, orçamento e arquivos escolhidos por você no Supabase. Os dados compartilhados da viagem são acessíveis aos participantes aprovados; os documentos e gastos pessoais têm controles próprios.':'Gachi stores account, profile, friendship, trip, activity, budget and selected file data in Supabase. Shared trip details are accessible to approved participants; personal documents and expenses have separate access controls.'}</Text>
      <Text style={s.subtitle}>{pt?'Sua foto e detalhes opcionais do perfil podem ser vistos por usuários autenticados, exceto contas bloqueadas. A busca de cidades e a previsão enviam os locais pesquisados ao Open-Meteo; o conversor envia os códigos de moedas ao Frankfurter. Os links de busca abrem serviços externos.':'Your photo and optional profile details are visible to signed-in travelers except blocked accounts. City and weather searches send searched locations to Open-Meteo; the converter sends currency codes to Frankfurter. Search links open external services.'}</Text>
      <Text style={s.subtitle}>{pt?'Você pode solicitar exclusão definitiva na área de segurança, bloquear ou denunciar usuários. Exportações e cópias offline ficam no seu dispositivo; não é possível revogar arquivos já compartilhados. Notificações push são opcionais e enviam apenas avisos genéricos.':'You can permanently delete your account in Security, block or report travelers. Exports and offline copies stay on your device; already shared files cannot be revoked. Push notifications are optional and send generic notices only.'}</Text>
    </Card>
    <Card><Text style={s.cardTitle}>{t('Terms of use (draft)')}</Text>
      <Text style={s.subtitle}>{pt?'Use o Gachi com respeito. Não publique conteúdo ilegal, abusivo ou de terceiros sem autorização. Não envie dados pessoais de outras pessoas sem consentimento. O aplicativo auxilia o planejamento, não realiza reservas nem garante preços, câmbio, clima ou disponibilidade. Confira diretamente com os prestadores.':'Use Gachi respectfully. Do not upload illegal, abusive or unauthorized third-party content. Do not share others’ personal data without consent. Gachi assists planning; it does not book trips or guarantee prices, exchange rates, weather or availability. Verify with providers directly.'}</Text>
      <Text style={s.subtitle}>{pt?'Este texto é preliminar para uma versão de teste. Antes da publicação oficial, serão definidos o responsável pelo serviço, contato de privacidade e regras completas de tratamento e retenção de dados.':'This is preliminary beta information. Before public release, the operator, privacy contact, and full data processing and retention terms must be finalized.'}</Text>
    </Card>
  </Screen>;
}
