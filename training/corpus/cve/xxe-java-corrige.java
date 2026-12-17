// CHEMIN: src/main/java/factures/ImportXmlSur.java
// ATTENDU: rien
public class ImportXmlSur {
  public Document lire(InputStream xml) throws Exception {
    DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
    dbf.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
    return dbf.newDocumentBuilder().parse(xml);
  }
}
