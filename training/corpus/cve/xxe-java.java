// CHEMIN: src/main/java/factures/ImportXml.java
// ATTENDU: XXE
public class ImportXml {
  public Document lire(InputStream xml) throws Exception {
    DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance(); // VULN:config
    return dbf.newDocumentBuilder().parse(xml);
  }
}
