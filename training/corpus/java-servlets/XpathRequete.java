// CHEMIN: src/main/java/app/XpathRequete.java
// ATTENDU: requête XPath
@WebServlet("/XpathRequete")
public class XpathRequete extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("produit");
    javax.xml.xpath.XPath xp = javax.xml.xpath.XPathFactory.newInstance().newXPath();
    String expression = "/catalogue/produit[@ref='" + param + "']";
    String resultat = xp.evaluate(expression, document); // VULN:auth
  }
}
