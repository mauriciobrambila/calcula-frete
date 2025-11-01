import React, { useEffect, useState } from 'react';
import { SafeAreaView, View, Text, TextInput, TouchableOpacity, FlatList, Alert, 
  StyleSheet, Platform, Linking, Share, KeyboardAvoidingView, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';

const STORAGE_KEY = '@frete_history_v1';

export default function App() {
  const [distancia, setDistancia] = useState(''); // km
  const [valorKm, setValorKm] = useState(''); // R$/km default
  const [taxaMinima, setTaxaMinima] = useState(''); // R$
  const [peso, setPeso] = useState(''); // kg
  const [altura, setAltura] = useState(''); // cm
  const [largura, setLargura] = useState(''); // cm
  const [comprimento, setComprimento] = useState(''); // cm
  const [observacao, setObservacao] = useState('');
  const [resultado, setResultado] = useState(null);
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch (err) {
      console.warn('Erro ao carregar histórico', err);
    }
  }

  async function saveHistory(newItem) {
    try {
      const next = [newItem, ...history].slice(0, 20); 
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setHistory(next);
    } catch (err) {
      console.warn('Erro ao salvar histórico', err);
    }
  }

  async function excluirItem(timestamp) {
    try {
      const next = history.filter((i) => i.timestamp !== timestamp);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setHistory(next);
    } catch (err) {
      console.warn('Erro ao excluir item', err);
    }
  }

  function editarItem(item) {  
    setDistancia(String(item.distancia));
    setValorKm(String(item.valorKm));
    setTaxaMinima(String(item.taxaMinima));
    setPeso(String(item.peso));
    setAltura(String(item.altura));
    setLargura(String(item.largura));
    setComprimento(String(item.comprimento));
    setObservacao(item.observacao || '');
    setResultado(item);
    excluirItem(item.timestamp);
  }

  function parseNumber(value) {
    if (!value && value !== 0) return 0;
    const v = String(value).replace(',', '.');
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }

  function calcularVolumeCm3(a, l, c) {
    return Math.max(0, a) * Math.max(0, l) * Math.max(0, c);
  }

  function sugerirVeiculo(volume) {
    if (volume <= 100000) return 'Moto / Bike';
    if (volume <= 500000) return 'Carro / Van';
    return 'Caminhão / Baú';
  }

  function calcular() {
    const d = parseNumber(distancia);
    const vKm = parseNumber(valorKm);
    const tMin = parseNumber(taxaMinima);
    const wt = parseNumber(peso);
    const a = parseNumber(altura);
    const l = parseNumber(largura);
    const c = parseNumber(comprimento);

    if (d <= 0) {
      Alert.alert('Erro', 'Informe uma distância válida (km).');
      return;
    }

    let custoBase = d * vKm;
    if (tMin > 0 && custoBase < tMin) custoBase = tMin;

    let taxaPeso = 0;
    if (wt > 20) {
      taxaPeso = (wt - 20) * ''; 
    }

    const volume = calcularVolumeCm3(a, l, c);
    let taxaVolume = 0;
    if (volume > 500000) taxaVolume = 50;
    else if (volume > 100000) taxaVolume = 20;
    const veiculo = sugerirVeiculo(volume);
    const total = Number((custoBase + taxaPeso + taxaVolume).toFixed(2));

    const res = {
      distancia: d,
      valorKm: vKm,
      taxaMinima: tMin,
      peso: wt,
      altura: a,
      largura: l,
      comprimento: c,
      volume,
      taxaPeso,
      taxaVolume,
      veiculo,
      total,
      observacao: observacao || null,
      timestamp: new Date().toISOString(),
    };

    setResultado(res);
    saveHistory(res);
  }

  function formatCurrency(n) {
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatCm3(n) {
    return `${n.toLocaleString('pt-BR')} cm³`;
  }

  function buildMensagem(res) {
    if (!res) return '';
    const lines = [];
    lines.push('📦 *Cotação de Frete* 📦');
    lines.push(`Distância: ${res.distancia} km`);
    lines.push(`Valor por km: ${formatCurrency(res.valorKm)}`);
    if (res.taxaMinima) lines.push(`Taxa mínima: ${formatCurrency(res.taxaMinima)}`);
    if (res.peso) lines.push(`Peso: ${res.peso} kg`);
    if (res.altura || res.largura || res.comprimento)
    lines.push(`Medidas: ${res.altura}x${res.largura}x${res.comprimento} cm`);
    if (res.volume) lines.push(`Volume: ${formatCm3(res.volume)}`);
    if (res.taxaPeso) lines.push(`Taxa por peso: ${formatCurrency(res.taxaPeso)}`);
    if (res.taxaVolume) lines.push(`Taxa por volume: ${formatCurrency(res.taxaVolume)}`);
    lines.push(`Veículo sugerido: ${res.veiculo}`);
    lines.push(`💰 *Total: ${formatCurrency(res.total)}*`);
    if (res.observacao) lines.push(`Observação: ${res.observacao}`);
    lines.push(`\nEnviado por: Calculador de Frete`);
    return lines.join('\n');
  }

  async function sendWhatsApp(res) {
    if (!res) return;
    const msg = encodeURIComponent(buildMensagem(res));

    const url = `whatsapp://send?text=${msg}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        await Share.share({ message: decodeURIComponent(msg) });
        return;
      }
      await Linking.openURL(url);
    } catch (err) {
      Alert.alert('Erro', 'Não foi possível abrir o WhatsApp.');
    }
  }

  async function shareGeneric(res) {
    if (!res) return;
    const text = buildMensagem(res);
    try {
      await Share.share({ message: text });
    } catch (err) {
      console.warn('Erro ao compartilhar', err);
    }
  }

  function clearFields() {
           setDistancia('');
           setValorKm('');
           setTaxaMinima('');
           setPeso('');
           setAltura('');
           setLargura('');
           setComprimento('');
           setObservacao('');
           setResultado(null);
  }

  function renderHistoryItem({ item }) {
    return (
      <View style={styles.historyItem}>
        <TouchableOpacity style={{ flex: 1 }} onPress={() => setResultado(item)}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="time-outline" size={20} />
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.historyTitle}>
                {formatCurrency(item.total)} • {item.distancia} km
              </Text>
              <Text style={styles.historySub}>
                {new Date(item.timestamp).toLocaleString()}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.historyButtons}>
          <TouchableOpacity
            style={styles.btnEditar}
            onPress={() => editarItem(item)}
          >
            <Ionicons name="create-outline" size={18} color="" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btnExcluir}
            onPress={() => excluirItem(item.timestamp)}
          >
            <Ionicons name="trash-outline" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <LinearGradient colors={["#f6f9fc", "#ffffff"]} style={{ flex: 1 }}>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.header}> Calculador de Frete</Text>
            <Text style={styles.subHeader}> Cotação Rápida - Salve e Compartilhe</Text>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>               Entradas</Text>

              <View style={styles.row}>
                <Ionicons name="navigate-outline" size={30} />
                <TextInput
                  placeholder="Distância (km)"
                  keyboardType="numeric"
                  value={distancia}
                  onChangeText={setDistancia}
                  style={styles.input}
                />
              </View>

              <View style={styles.row}>
                <Ionicons name="cash-outline" size={30} />
                <TextInput
                  placeholder="Valor por km (R$)"
                  keyboardType="numeric"
                  value={valorKm}
                  onChangeText={setValorKm}
                  style={styles.input}
                />
              </View>

              <View style={styles.row}>
                <Ionicons name="beaker-outline" size={30} />
                <TextInput
                  placeholder="Taxa mínima (R$)"
                  keyboardType="numeric"
                  value={taxaMinima}
                  onChangeText={setTaxaMinima}
                  style={styles.input}
                />
              </View>

              <View style={styles.row}>
                <Ionicons name="cube-outline" size={30} />
                <TextInput
                  placeholder="Peso (kg)"
                  keyboardType="numeric"
                  value={peso}
                  onChangeText={setPeso}
                  style={styles.input}
                />
              </View>

              <Text style={[styles.cardSubtitle, { marginTop: 5 }]}>                   Medidas(cm)</Text>

              <View style={styles.rowSmall}>
                <TextInput
                  placeholder="Altura"
                  keyboardType="numeric"
                  value={altura}
                  onChangeText={setAltura}
                  style={[styles.inputSmall, { marginRight: 2 }]}
                />
                <TextInput
                  placeholder="Largura"
                  keyboardType="numeric"
                  value={largura}
                  onChangeText={setLargura}
                  style={[styles.inputSmall, { marginRight: 2 }]}
                />
                <TextInput
                  placeholder="Comprimento"
                  keyboardType="numeric"
                  value={comprimento}
                  onChangeText={setComprimento}
                  style={styles.inputSmall}
                />
              </View>

              <TextInput
                placeholder="Observação (opcional)"
                value={observacao}
                onChangeText={setObservacao}
                style={[styles.input, { marginTop: 2 }]}
              />

<View style={styles.buttonsRow}>
  <TouchableOpacity style={styles.primaryButton} onPress={calcular}>
    <Ionicons name="calculator-outline" size={28} color="#fff" />
    <Text style={styles.primaryButtonText}>Calcular</Text>
  </TouchableOpacity>

  <TouchableOpacity style={styles.ghostButton} onPress={clearFields}>
    <Text style={styles.ghostButtonText}> Limpar campos  </Text>
  </TouchableOpacity>
</View>
</View>

            {resultado && (
              <View style={[styles.card, { marginTop: 2 }]}>
                <Text style={styles.cardTitle}>              Resultado</Text>
                <View style={{ marginVertical: 8 }}>
                  <Text style={styles.resultText}>Distância: {resultado.distancia} km</Text>
                  <Text style={styles.resultText}>Valor por km: {formatCurrency(resultado.valorKm)}</Text>
                  <Text style={styles.resultText}>Taxa mínima: {formatCurrency(resultado.taxaMinima)}</Text>
                  <Text style={styles.resultText}>Peso: {resultado.peso} kg</Text>
                  <Text style={styles.resultText}>
                    Medidas: {resultado.altura}x{resultado.largura}x{resultado.comprimento} cm</Text>
                  <Text style={styles.resultText}>Volume: {formatCm3(resultado.volume)}</Text>
                  {resultado.taxaPeso ? (
                    <Text style={styles.resultText}>Taxa por peso: {formatCurrency(resultado.taxaPeso)}</Text>
                  ) : null}
                  {resultado.taxaVolume ? (
                    <Text style={styles.resultText}>Taxa por volume: {formatCurrency(resultado.taxaVolume)}</Text>
                  ) : null}
            
                  <Text style={styles.resultText}>Veículo sugerido: {resultado.veiculo}</Text>
                  {resultado.observacao ? (
                    <Text style={styles.resultText}>Observação: {resultado.observacao}</Text>
                  ) : null}
                   <Text style={[styles.resultText, styles.totalText]}>
                     Total: {formatCurrency(resultado.total)}💰💰
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <TouchableOpacity style={styles.shareButton} onPress={() => sendWhatsApp(resultado)}>
                    <Ionicons name="logo-whatsapp" size={22} color="#fff" />
                    <Text style={styles.shareButtonText}> WhatsApp    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.shareButtonAlt} onPress={() => shareGeneric(resultado)}>
                    <Ionicons name="share-social-outline" size={22} />
                    <Text style={styles.shareButtonAltText}>Compartilhar  </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={{ height: 12 }} />
          </ScrollView>

          <View style={{ paddingHorizontal: 15, paddingBottom: 5 }}>
            <View style={[styles.card, { marginTop: 16 }]}>
              <Text style={styles.cardTitle}>     Histórico (últimos 20)</Text>
              {history.length === 0 ? (
                <Text style={styles.empty}>          Nenhum cálculo salvo. </Text>
              ) : (
                <FlatList
                  data={history}
                  keyExtractor={(i) => i.timestamp}
                  renderItem={renderHistoryItem}
                  ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
                   style={{ maxHeight:225 }}
                />
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { 
    fontSize: 26, 
    fontWeight: '700',
    marginTop: 16,
    color: '#0f172a'
     },
  subHeader: {
     color: '#475569', 
     marginBottom: 2 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 6,
  },
  cardTitle: { 
    fontSize: 18, 
    fontWeight: '600',
    marginBottom: 6 
    },
  cardSubtitle: {
     fontSize: 14,
     color: '#64748b'
     },
  row: {
     flexDirection: 'row',
      alignItems: 'center', 
      marginBottom: 4
     },
  rowSmall: {
     flexDirection: 'row',
      alignItems: 'center',
       marginBottom: 2 
      },
  input: {
    flex: 1,
    marginLeft: 10,
    borderWidth: 1,
    borderColor: 'green',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fbfbff',
  },
  inputSmall: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'green',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fbfbff',
  },
  primaryButton: {
    marginTop: 6,
    paddingVertical: 8,
    width: 140,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: '#007bff',
    borderRadius: 12,
    marginRight: 2,
  },
  primaryButtonText: { 
    color: '#fff',
    marginLeft: 14, 
    fontWeight: '800'
   },
  ghostButton: { 
    marginTop: 8, 
    alignItems: 'center',
    //flex: 1, // ocupa metade do espaço
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'green',
    justifyContent: 'center',
    marginLeft: 8,
    
  },
  ghostButtonText: {
     color: '#475569'
     },
  resultText: { 
    color: '#0f172a',
    marginBottom: 4
   },
  totalText: {
     fontSize: 16, 
     fontWeight: '800',
     marginTop: 4 
    },
  shareButton: {
    marginTop: 4,
    backgroundColor: '#25D366',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  shareButtonText: { 
    color: '#fff',
     marginLeft: 6,
      fontWeight: '800'
     },
  shareButtonAlt: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: 'green',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  shareButtonAltText: { 
    marginLeft: 6,
     color: '#0f172a'
     },
  historyItem: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyTitle: { 
    fontWeight: '600'
   },
  historySub: {
     color: '#64748b',
      fontSize: 12 
    },
  empty: { color: '#64748b',
     paddingVertical: 8 
    },
  historyButtons: {
    flexDirection: 'row',
    marginLeft: 10,
  },
  btnEditar: {
    backgroundColor: '#fbbf24',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 6,
    marginRight: 14,
  },
  btnExcluir: {
    backgroundColor: '#ef4444',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between', // espaço entre os botões
    marginTop: 5,
    alignItems: 'center',

  },
});
